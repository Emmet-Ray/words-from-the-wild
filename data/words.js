import { useStore } from "./database.js";

const storeName = "savedWords";

export async function saveWord(entry) {
  // A repeat save can supply a missing lemma without replacing the original notes.
  let changed = false;
  await useStore(storeName, "readwrite", (store) => {
    const request = store.get(entry.id);
    request.onsuccess = () => {
      const existing = request.result;
      if (!existing) {
        store.add(entry);
        changed = true;
        return;
      }
      const { text, selectionStart, selectionEnd } = existing.context;
      const selected = text.slice(selectionStart, selectionEnd).toLowerCase();
      if (existing.word.toLowerCase() === selected && entry.word !== selected) {
        store.put({ ...existing, word: entry.word });
        changed = true;
      }
    };
    return request;
  });
  return changed;
}

export async function listWords() {
  const words = await useStore(storeName, "readonly", (store) => store.getAll());
  // Older entries stored the original casing. Keep their IDs and source text intact.
  for (const entry of words) entry.word = entry.word.toLowerCase();
  return words.sort((first, second) => second.savedAt - first.savedAt);
}

export function deleteWord(id) {
  return useStore(storeName, "readwrite", (store) => store.delete(id));
}
