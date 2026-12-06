import { useStore } from "./database.js";

const storeName = "savedWords";

export async function saveWord(entry) {
  // Keep the duplicate check and insert in one transaction, including across tabs.
  const existingId = await useStore(storeName, "readwrite", (store) => {
    const request = store.getKey(entry.id);
    request.onsuccess = () => {
      if (request.result === undefined) store.add(entry);
    };
    return request;
  });
  return existingId === undefined;
}

export async function listWords() {
  const words = await useStore(storeName, "readonly", (store) => store.getAll());
  return words.sort((first, second) => second.savedAt - first.savedAt);
}

export function deleteWord(id) {
  return useStore(storeName, "readwrite", (store) => store.delete(id));
}
