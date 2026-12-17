import { historyKeys, normalizeSpace } from "./occurrence.js";

// Keep the existing database name so version 1 settings are upgraded in place.
const databaseName = "words-from-the-wild-settings";

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 4);
    request.onupgradeneeded = (event) => {
      if (event.oldVersion < 1) request.result.createObjectStore("settings");
      if (event.oldVersion < 2) request.result.createObjectStore("savedWords", { keyPath: "id" });
      const words = request.transaction.objectStore("savedWords");
      if (event.oldVersion < 3) {
        words.createIndex("selected", "selected");
        const cache = request.result.createObjectStore("lookupCache", { keyPath: "id", autoIncrement: true });
        cache.createIndex("selected", "selected");
      }
      if (event.oldVersion < 4) {
        words.createIndex("historyKeys", "historyKeys", { multiEntry: true });
        words.openCursor().onsuccess = ({ target }) => {
          const cursor = target.result;
          if (!cursor) return;
          const entry = cursor.value;
          const { text, selectionStart, selectionEnd } = entry.context;
          entry.selected = normalizeSpace(text.slice(selectionStart, selectionEnd));
          entry.historyKeys = historyKeys(entry.selected, entry.word);
          cursor.update(entry);
          cursor.continue();
        };
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function useStore(name, mode, run) {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(name, mode);
      const request = run(transaction.objectStore(name));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}
