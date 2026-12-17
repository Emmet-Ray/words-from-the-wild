const report = document.querySelector("#report");
let failures = 0;
function check(name, passed) {
  if (!passed) failures++;
  report.append(`${passed ? "PASS" : "FAIL"} ${name}\n`);
}

function cue(tStartMs, text, dDurationMs = 2000) {
  return { tStartMs, dDurationMs, segs: [{ utf8: text }] };
}

const events = [
  cue(2000, "Outside."),
  cue(31000, "I didn't realize"),
  cue(33000, "how busted"),
  cue(35000, "this thing really was."),
  cue(51000, "Outside."),
];
const track = parseCaptionTrack(JSON.stringify({ events }));
const firstPlay = trackContext(track, 33.5, "how busted", 4, 10);
check("首次播放可补入尚未显示的后文，排除时间窗口外的内容",
  firstPlay?.contextText === "I didn't realize how busted this thing really was." &&
  firstPlay.contextText.slice(firstPlay.selectionStart, firstPlay.selectionEnd) === "busted");
check("字幕内容、时间或语言不匹配时不采用字幕轨",
  !trackContext(track, 33.5, "另一句", 0, 3) && !trackContext(track, 36, "how busted", 4, 10) &&
  !trackContext(track, 41, "this thing really was.", 0, 4));
const auto = parseCaptionTrack(JSON.stringify({ events: [
  { tStartMs: 0, wpWinPosId: 1 },
  cue(1000, "Well,"),
  cue(3000, "\n"),
  { tStartMs: 3000, dDurationMs: 3000, segs: [
    { utf8: "this is" }, { utf8: " busted", tOffsetMs: 600 }, { utf8: " again.", tOffsetMs: 2100 },
  ] },
] }));
const rolling = trackContext(auto, 4, "Well,  this is busted", 15, 21);
check("自动字幕跨行滚动时保留选区空格，补全同一行未出现的词",
  rolling?.contextText === "Well,  this is busted again." && rolling.selectedText === "busted" &&
  rolling.selectionStart === 15);
check("不会把短词匹配到别的单词内部", !trackContext(track, 36, "is", 0, 2));
const repeated = parseCaptionTrack(JSON.stringify({ events: [
  cue(4000, "light"), cue(6000, "and"), cue(8000, "light"), cue(10000, "again"),
] }));
const second = trackContext(repeated, 8, "light", 0, 5);
check("重复字幕根据时间定位到第二处", second?.contextText === "light and light again" && second.selectionStart === 10);
check("无文本的轨道不影响取词", !trackContext(parseCaptionTrack("{}"), 4, "test", 0, 4));

const video = document.querySelector("video");
let paused = false;
Object.defineProperty(video, "paused", { get: () => paused });
Object.defineProperty(video, "currentTime", { value: 42.8 });
video.pause = () => { paused = true; };
video.play = async () => { paused = false; };

const root = document.querySelector(".caption-window");
const lines = root.querySelectorAll(".caption-visual-line");
function pointer(type, line, word) {
  const node = lines[line].querySelector(".ytp-caption-segment").firstChild;
  const range = document.createRange();
  range.setStart(node, node.data.indexOf(word));
  range.setEnd(node, node.data.indexOf(word) + word.length);
  const rect = range.getBoundingClientRect();
  const clientX = rect.left + rect.width / 2;
  const clientY = rect.top + rect.height / 2;
  document.elementFromPoint(clientX, clientY).dispatchEvent(new PointerEvent(type, {
    bubbles: true, cancelable: true, isPrimary: true, pointerType: "mouse", clientX, clientY,
  }));
}

pointer("pointermove", 1, "light");
check("悬停暂停并高亮", paused && CSS.highlights.get("words-from-the-wild")?.size === 1);
document.body.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerType: "mouse" }));
check("只悬停后移开即可恢复播放", !paused && !CSS.highlights.has("words-from-the-wild"));
pointer("pointerdown", 1, "light");
pointer("pointerup", 1, "light");
const selected = capturedSelection?.context;
check("定位第二次出现的单词", selected?.selectedText === "light" &&
  selected.selectionStart === selected.contextText.lastIndexOf("light"));
check("保存选词时间", new URL(capturedSelection.source.url).searchParams.get("t") === "42s");
document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
check("关闭后恢复播放", !paused && widget.hidden);
paused = true;
pointer("pointerdown", 1, "isn't");
pointer("pointermove", 0, "the");
pointer("pointerup", 0, "the");
check("反向跨行拖选并保留缩写", capturedSelection?.context.selectedText === "the light. That light isn't");
clearSelection();
check("原本暂停时不自动播放", paused);
const caption = readCaption(root);
check("拼接跨标签单词", caption.words.at(-1).range.toString() === "busted");

function queryCaption(word) {
  pointer("pointerdown", 1, word);
  pointer("pointerup", 1, word);
  openLookup();
}

paused = false;
queryCaption("light");
document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, isPrimary: true }));
document.body.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, isPrimary: true }));
check("点击卡片外仍保留字幕查询和暂停状态", paused && !preview.hidden && !widget.hidden);
queryCaption("isn't");
check("改查同一视频的其他词不会恢复播放", paused && heading.textContent === "isn't");
closeButton.click();
check("直接关闭字幕查询恢复原来的播放状态", !paused && widget.hidden);

queryCaption("light");
paused = false;
video.dispatchEvent(new Event("play"));
check("手动播放后查询保留，解除字幕高亮", !preview.hidden && !widget.hidden &&
  !CSS.highlights.has("words-from-the-wild"));
paused = true;
document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
check("用户再次暂停后关闭卡片不会恢复播放", paused && widget.hidden);
queryCaption("light");
video.dispatchEvent(new Event("seeking"));
check("快进快退时保留已查询的卡片", !preview.hidden && !widget.hidden);
document.dispatchEvent(new Event("yt-navigate-start"));
check("离开视频关闭查询卡片", preview.hidden && widget.hidden && paused);

// Exercise the early caption listener through the same boundary as the page.
const originalUrl = location.href;
history.replaceState(null, "", "?v=test");
function deliver(videoId, trackId, body) {
  const detail = JSON.stringify({ videoId, trackId, body });
  window.dispatchEvent(new CustomEvent("words-from-the-wild:captions", { detail }));
}
function selectLight() {
  pointer("pointerdown", 1, "light");
  pointer("pointerup", 1, "light");
  const result = capturedSelection?.context;
  clearSelection();
  return result;
}
const visible = "Turn on the light. That light isn't busted.";
const body = JSON.stringify({ events: [cue(42000, visible), cue(44000, "Look again.")] });
deliver("test", "en", body);
deliver("other", "en", JSON.stringify({ events: [cue(42000, visible), cue(44000, "Wrong.")] }));
const enriched = selectLight();
check("初次选词时采用本视频字幕，忽略其他视频响应",
  enriched?.contextText === visible + " Look again." && enriched.selectionStart === visible.lastIndexOf("light"));
deliver("test", "de", "");
check("切换语言后等待新字幕时不使用旧轨道", selectLight()?.contextText === visible);
deliver("test", "de", "not JSON");
check("字幕解析失败时仍能以屏幕文字取词", selectLight()?.contextText === visible);
deliver("test", "en", body);
document.dispatchEvent(new Event("yt-navigate-start"));
check("视频切换清空旧字幕轨", selectLight()?.contextText === visible);
history.replaceState(null, "", originalUrl);
paused = false;
pointer("pointerdown", 1, "light");
pointer("pointerup", 1, "light");
root.replaceChildren("A later caption.");
positionWidget();
check("字幕刷新后仍可查询选词时的原文", !widget.hidden &&
  capturedSelection?.context.contextText === "Turn on the light. That light isn't busted.");
document.dispatchEvent(new Event("yt-navigate-start"));
check("切换视频时清理选词且不会自动播放", widget.hidden && paused && !CSS.highlights.has("words-from-the-wild"));
const timeline = captionTimeline();
timeline.record(2, "Unrelated.");
timeline.record(40, "Well, this");
timeline.record(41, "Well, this is");
timeline.record(44, "busted. Again.");
const context = timeline.contextAt(42, "this is busted.", 8, 14);
check("合并前后滚动字幕并排除过远的片段", context.contextText === "Well, this is busted. Again." &&
  context.contextText.slice(context.selectionStart, context.selectionEnd) === "busted");
check("时间链接保留视频和列表，替换旧时间", captionSource("https://www.youtube.com/watch?v=abc&list=123&t=1s#t=2", 8.7).url ===
  "https://www.youtube.com/watch?v=abc&list=123&t=8s");
report.dataset.failures = failures;
