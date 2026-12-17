import { deleteWord, listWords } from "../data/words.js";
import { renderOriginal } from "./original.js";
import { sortWords } from "./sort-words.js";

const sortControl = document.querySelector(".word-sort");
const order = document.querySelector("#order");
const count = document.querySelector("#word-count");
const list = document.querySelector("#word-list");
const emptyState = document.querySelector(".empty-library");
const status = document.querySelector("#word-list-status");
const template = document.querySelector("#saved-word-template");
const dateFormat = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" });

let entries = null;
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

  const { text, selectionStart, selectionEnd } = entry.context;
  renderOriginal(item.querySelector("[data-original]"), entry.original, text, selectionStart, selectionEnd, entry.word);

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
  source.querySelector("span").textContent = entry.source.title;
  source.title = entry.source.title;
  return item;
}

async function removeEntry(entry, button) {
  if (!window.confirm(`删除「${entry.word}」的这条记录？`)) return;

  const index = Array.from(list.children).indexOf(button.closest("li"));
  const restoreFocus = document.activeElement === button;
  button.disabled = true;
  try {
    await deleteWord(entry.id);
    await refreshWords();
    if (restoreFocus && !button.isConnected && !list.closest("#words").hidden) {
      const next = list.children[index] ?? list.lastElementChild;
      (next?.querySelector("[data-delete-word]") ?? document.querySelector("#words-title")).focus();
    }
  } catch {
    status.textContent = "删除失败，请重试。";
  } finally {
    button.disabled = false;
  }
}

function renderList() {
  if (!entries) return;
  const empty = entries.length === 0;
  sortControl.hidden = empty;
  emptyState.hidden = !empty;
  list.hidden = empty;
  count.textContent = empty ? "" : `${entries.length} 条`;
  status.textContent = "";
  const cards = document.createDocumentFragment();
  for (const word of sortWords(entries, order.value)) cards.append(renderWord(word));
  list.replaceChildren(cards);
}

order.addEventListener("change", renderList);

export async function refreshWords() {
  const currentLoad = ++loadId;
  try {
    const words = await listWords();
    if (currentLoad !== loadId) return;
    if (entries?.length === words.length &&
        words.every(({ id, savedAt, word, revision }, i) =>
          id === entries[i].id && savedAt === entries[i].savedAt && word === entries[i].word &&
          revision === entries[i].revision)) return;
    entries = words;
    renderList();
  } catch {
    if (currentLoad !== loadId) return;
    entries = null;
    sortControl.hidden = list.hidden = emptyState.hidden = true;
    count.textContent = "";
    status.textContent = "无法读取生词本，请刷新后重试。";
  }
}
