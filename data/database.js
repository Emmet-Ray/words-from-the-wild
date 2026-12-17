import { normalizeSpace } from "./occurrence.js";

// Keep the existing database name so version 1 settings are upgraded in place.
const databaseName = "words-from-the-wild-settings";

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 3);
    request.onupgradeneeded = (event) => {
      if (event.oldVersion < 1) request.result.createObjectStore("settings");
      if (event.oldVersion < 2) request.result.createObjectStore("savedWords", { keyPath: "id" });
      if (event.oldVersion < 3) {
        const words = request.transaction.objectStore("savedWords");
        words.createIndex("selected", "selected");
        words.openCursor().onsuccess = ({ target }) => {
          const cursor = target.result;
          if (!cursor) return;
          const entry = cursor.value;
          const { text, selectionStart, selectionEnd } = entry.context;
          entry.selected = normalizeSpace(text.slice(selectionStart, selectionEnd));
          cursor.update(entry);
          cursor.continue();
        };
        const cache = request.result.createObjectStore("lookupCache", { keyPath: "id", autoIncrement: true });
        cache.createIndex("selected", "selected");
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
