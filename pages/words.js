import { deleteWord, listWords } from "../data/words.js";

const list = document.querySelector("#word-list");
const emptyState = document.querySelector(".empty-library");
const status = document.querySelector("#word-list-status");
const template = document.querySelector("#saved-word-template");
const dateFormat = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" });

let displayedIds = [];
let loadId = 0;

function renderWord(entry) {
  const item = template.content.firstElementChild.cloneNode(true);
  item.querySelector("[data-word]").textContent = entry.word;

  const savedAt = new Date(entry.savedAt);
  const time = item.querySelector("[data-saved-at]");
  time.dateTime = savedAt.toISOString();
  time.textContent = dateFormat.format(savedAt);

  const deleteButton = item.querySelector("[data-delete-word]");
  deleteButton.setAttribute("aria-label", `删除「${entry.word}」`);
  deleteButton.addEventListener("click", () => void removeEntry(entry, deleteButton));

  item.querySelector("[data-original]").textContent = entry.original;

  const contextual = entry.explanations.filter(({ label }) => label === "上下文释义");
  const others = entry.explanations.filter(({ label }) => label !== "上下文释义");
  const explanations = item.querySelector("[data-explanations]");
  for (const { label, value } of [...contextual, ...others]) {
    const term = document.createElement("dt");
    const definition = document.createElement("dd");
    term.textContent = label;
    definition.textContent = value;
    explanations.append(term, definition);
  }

  const source = item.querySelector("[data-source]");
  source.href = entry.source.url;
  source.textContent = entry.source.title;
  return item;
}

async function removeEntry(entry, button) {
  if (!window.confirm(`删除「${entry.word}」的这条记录？`)) return;

  const restoreFocus = document.activeElement === button;
  button.disabled = true;
  try {
    await deleteWord(entry.id);
    await refreshWords();
    if (restoreFocus && !button.isConnected && !list.closest("#words").hidden) {
      document.querySelector("#words-title").focus({ preventScroll: true });
    }
  } catch {
    status.textContent = "删除失败，请重试。";
  } finally {
    button.disabled = false;
  }
}

export async function refreshWords() {
  const currentLoad = ++loadId;
  try {
    const words = await listWords();
    if (currentLoad !== loadId) return;

    if (words.length !== displayedIds.length || words.some(({ id }, index) => id !== displayedIds[index])) {
      const cards = document.createDocumentFragment();
      for (const word of words) cards.append(renderWord(word));
      list.replaceChildren(cards);
      displayedIds = words.map(({ id }) => id);
    }
    emptyState.hidden = words.length > 0;
    list.hidden = words.length === 0;
    status.textContent = "";
  } catch {
    if (currentLoad === loadId) status.textContent = "无法读取生词本，请刷新后重试。";
  }
}
