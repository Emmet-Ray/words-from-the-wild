import { lookupSentence } from "../background/lookup.js";
import { createSavedWord, saveLookupResult } from "../background/save-word.js";
import { useStore } from "../data/database.js";
import { cachedLookup, cacheLookup, clearLookupCache } from "../data/lookup-cache.js";
import { readLookupSettings, saveDeepSeekApiKey, saveLookupSettings } from "../data/settings.js";
import { deleteWord, listWords, saveWord } from "../data/words.js";

const report = document.querySelector("#report");
let failures = 0;
function check(name, passed) {
  if (!passed) failures++;
  report.append(`${passed ? "PASS" : "FAIL"} ${name}\n`);
}

// Run against a throwaway database, including an upgrade from version 2.
const open = indexedDB.open.bind(indexedDB);
const name = "cache-test-" + crypto.randomUUID();
indexedDB.open = (_, version) => open(name, version);
const url = "https://example.org/a";
const original = "Turn on the light.";
const lamp = select(original, "light");
const savedId = JSON.stringify(["light", original, url]);
function select(contextText, selectedText, selectionStart = contextText.indexOf(selectedText)) {
  return { contextText, selectedText, selectionStart, selectionEnd: selectionStart + selectedText.length };
}

function seed() {
  return new Promise((resolve, reject) => {
    const request = open(name, 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore("settings");
      db.createObjectStore("savedWords", { keyPath: "id" }).add({
        id: savedId, word: "light", original, savedAt: 123,
        context: { text: original, selectionStart: lamp.selectionStart, selectionEnd: lamp.selectionEnd },
        source: { url, title: "A" }, explanations: [{ label: "含义", value: "旧收藏" }],
      });
    };
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onerror = () => reject(request.error);
  });
}

const fetch = window.fetch;
let calls = 0;
let sentence;
let lemma;
window.fetch = async (_, options) => {
  calls++;
  const input = JSON.parse(JSON.parse(options.body).messages[1].content);
  if (!sentence) return Response.error();
  const content = JSON.stringify({
    sentence, lemma, explanations: Object.fromEntries(input.fields.map(field => [field.id, "解释" + calls])),
  });
  return Response.json({ choices: [{ finish_reason: "stop", message: { content } }] });
};

const query = (context, sourceUrl = url, refresh = false) => lookupSentence({ context, sourceUrl, refresh }, sourceUrl);
const save = (context, result, sourceUrl = url) => saveLookupResult({
  context, ...result, source: { url: sourceUrl, title: "Example" }, updateId: result.savedId,
}, sourceUrl);
const meaning = result => result.explanations?.[0]?.value;

async function run() {
  await seed();
  const legacy = await query(lamp);
  check("旧收藏升级后无需密钥即可查看", legacy.savedId === savedId && meaning(legacy) === "旧收藏" && calls === 0);
  check("当前原句不计入其他语境", !legacy.history);
  const offline = await query(select("Light can travel.", "Light"));
  check("未设置密钥也可以按原词查看旧收藏，保留当前查询错误",
    offline.status === "missing_key" && offline.history?.examples[0].field.value === "旧收藏" && calls === 0);
  const elsewhere = await query(lamp, "https://elsewhere.test/b");
  check("跨站复用释义并允许另存当前出处", elsewhere.savedElsewhere && !elsewhere.savedId &&
    (await save(lamp, elsewhere, "https://elsewhere.test/b")).status === "saved");
  await saveDeepSeekApiKey("test-only");
  sentence = original;
  const refreshed = await query(lamp, url, true);
  check("主动查询绕过收藏且不会自动覆盖", refreshed.refreshed && meaning(refreshed) === "解释1" &&
    meaning(await query(lamp)) === "旧收藏");
  const result = await save(lamp, refreshed);
  const updated = (await listWords()).find(word => word.id === savedId);
  check("确认后只更新当前来源的释义，保留原句与时间", result.status === "updated" &&
    updated.original === original && updated.savedAt === 123 && updated.source.title === "A" &&
    meaning(await query(lamp)) === "解释1" && meaning(await query(lamp, "https://elsewhere.test/b")) === "旧收藏");

  sentence = "This bag is light.";
  const bag = select(sentence, "light");
  const [first, concurrent] = await Promise.all([query(bag), query(bag)]);
  check("不同语境重新查，并发相同查询合并", calls === 2 && meaning(first) === "解释2" && meaning(concurrent) === "解释2");
  const previous = first.history?.examples[0];
  check("多个出处的同一语境只提示最近一条，历史释义不替代当前查询",
    first.history?.count === 1 && previous.source.url === "https://elsewhere.test/b" &&
    previous.field.value === "旧收藏" && previous.before === "Turn on the " && previous.selected === "light");
  const wrapped = select("New paragraph. This bag\nis light. Next.", "light");
  const reused = await query(wrapped, "https://elsewhere.test/b");
  check("上下文和换行变化后保留当前原句", reused.sentence === "This bag\nis light." && calls === 2);
  const settings = await readLookupSettings();
  await saveLookupSettings({ ...settings, additionalPrompt: "不同提示" });
  check("改提示词后未收藏结果失效", meaning(await query(bag)) === "解释3");
  await saveLookupSettings({ ...settings, presetIds: ["part_of_speech"] });
  check("改字段后重新查询，收藏优先", (await query(bag)).explanations[0].label === "词性" &&
    calls === 4 && meaning(await query(lamp)) === "解释1" && calls === 4);
  const fresh = await query(bag, url, true);
  check("重新查询成功后替换本地结果", meaning(fresh) === "解释5" && meaning(await query(bag)) === "解释5" && calls === 5);
  sentence = null;
  await query(bag, url, true);
  check("请求失败不覆盖成功结果", meaning(await query(bag)) === "解释5" && calls === 6);
  await clearLookupCache();
  check("清缓存不影响收藏", meaning(await query(lamp)) === "解释1" && (await query(bag)).status !== "success" && calls === 7);
  sentence = "This bag is light.";
  check("失败结果不会写入缓存", meaning(await query(bag)) === "解释8");
  const youtube = "https://www.youtube.com/watch?v=test&t=15s";
  await save(bag, await query(bag, youtube), youtube);
  const replay = await query(bag, youtube.replace("15s", "17s"));
  check("同一视频时间略变仍识别为已收藏", !!replay.savedId && calls === 8);
  check("已收藏结果也显示其他语境，不重复当前视频", replay.history?.count === 1 &&
    replay.history.examples[0].source.url !== youtube);

  sentence = "Watch the watch and watch carefully.";
  const noun = select(sentence, "watch");
  const verb = select(sentence, "watch", sentence.lastIndexOf("watch"));
  await save(noun, await query(noun));
  await save(verb, await query(verb));
  check("一句中重复的同一个词按选区位置分别保存", calls === 10 &&
    meaning(await query(noun)) === "解释9" && meaning(await query(verb)) === "解释10" && calls === 10);
  const otherWatch = (await query(noun)).history;
  check("相同句子里的另一处用法有独立高亮位置", otherWatch?.count === 1 &&
    otherWatch.examples[0].before === "Watch the watch and ");
  check("拒绝用另一处相同拼写更新收藏", (await save(bag, { ...first, savedId })).status === "stale_save");
  await deleteWord(savedId);
  check("旧卡片不会重新创建已删除的记录", (await save(lamp, refreshed)).status === "stale_save");

  sentence = "take a break";
  const captions = select("well then take a break and come back", "break");
  const answer = await query(captions);
  check("无标点的连续字幕在相同选区复用缓存",
    meaning(await query(captions)) === meaning(answer) && calls === 11);
  await save(captions, answer);
  check("相同字幕选区复用收藏，其他上下文中的片段不误命中",
    !!(await query(captions)).savedId && calls === 11 &&
    !(await query(select("please take a break now", "break"))).savedId && calls === 12);

  sentence = "Please go home.";
  const go = select(sentence, "go");
  const initial = await query(go);
  const went = select("They went out.", "went");
  await save(went, { sentence: went.contextText, lemma: "go", explanations: [
    { label: "词性", value: "动词" }, { label: "上下文释义", value: "出门" },
  ] });
  const cached = await query(go);
  check("缓存命中时实时关联新收藏的词形，优先展示上下文释义", !initial.history &&
    cached.history?.examples[0].selected === "went" && cached.history.examples[0].field.value === "出门" &&
    meaning(cached) === meaning(initial) && calls === 13);
  await deleteWord((await query(went)).savedId);
  check("删除后下一次查询不再提示，历史未写入缓存", !(await query(go)).history && calls === 13);

  for (let i = 1; i <= 4; i++) {
    const context = select(`We go to gate ${i}.`, "go");
    await saveWord(createSavedWord({
      context, sentence: context.contextText, explanations: [{ label: "含义", value: "前往" }], source: { url },
    }, url, i));
  }
  const recent = (await query(go)).history;
  check("统计全部其他语境，只展示最近三条", recent?.count === 4 && recent.examples.length === 3 &&
    recent.examples[0].after === " to gate 4.");
  sentence = "Everything goes well.";
  lemma = "go";
  const goes = select(sentence, "goes");
  const related = await query(goes);
  check("查询变形词时使用当前词头查找收藏，不直接复用其他语境的释义",
    related.history?.count === 4 && meaning(related) === "解释14" && !related.savedId);
  check("重新查询后仍保留词头关联", (await query(goes, url, true)).history?.count === 4 && calls === 15);

  await clearLookupCache();
  await useStore("lookupCache", "readwrite", store => {
    for (let i = 0; i < 1000; i++) store.add({ selected: "w" + i, before: "", after: "", settings: "profile" });
    return store.count();
  });
  const word = i => select("w" + i, "w" + i);
  await cachedLookup(word(0), "profile");
  await cacheLookup(word(1000), "profile", { status: "success", sentence: "w1000", explanations: first.explanations });
  check("超过 1000 条仅淘汰最久未用的记录", await cachedLookup(word(0), "profile") &&
    !(await cachedLookup(word(1), "profile")) && await useStore("lookupCache", "readonly", store => store.count()) === 1000);
}

try {
  await run();
} catch (error) {
  check(error.stack, false);
} finally {
  window.fetch = fetch;
  delete indexedDB.open;
  indexedDB.deleteDatabase(name);
  report.dataset.failures = failures;
}
