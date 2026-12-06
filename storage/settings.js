import { defaultLookupSettings, normalizeLookupSettings } from "../lookup/settings.js";

const databaseName = "words-from-the-wild-settings";
const storeName = "settings";
const keyName = "deepseekApiKey";
const lookupSettingsKey = "lookupSettings";

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function useSettings(mode, run) {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, mode);
      const request = run(transaction.objectStore(storeName));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

export function readDeepSeekApiKey() {
  return useSettings("readonly", (store) => store.get(keyName));
}

export function saveDeepSeekApiKey(key) {
  return useSettings("readwrite", (store) => store.put(key, keyName));
}

export function clearDeepSeekApiKey() {
  return useSettings("readwrite", (store) => store.delete(keyName));
}

export async function readLookupSettings() {
  const settings = await useSettings("readonly", (store) => store.get(lookupSettingsKey));
  return settings === undefined ? defaultLookupSettings : normalizeLookupSettings(settings);
}

export function saveLookupSettings(settings) {
  const normalized = normalizeLookupSettings(settings);
  return useSettings("readwrite", (store) => store.put(normalized, lookupSettingsKey));
}
