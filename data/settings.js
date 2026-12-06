import { useStore } from "./database.js";
import { defaultLookupSettings, normalizeLookupSettings } from "./fields.js";

const storeName = "settings";
const keyName = "deepseekApiKey";
const lookupSettingsKey = "lookupSettings";

export function readDeepSeekApiKey() {
  return useStore(storeName, "readonly", (store) => store.get(keyName));
}

export function saveDeepSeekApiKey(key) {
  return useStore(storeName, "readwrite", (store) => store.put(key, keyName));
}

export function clearDeepSeekApiKey() {
  return useStore(storeName, "readwrite", (store) => store.delete(keyName));
}

export async function readLookupSettings() {
  const settings = await useStore(storeName, "readonly", (store) => store.get(lookupSettingsKey));
  return settings === undefined ? defaultLookupSettings : normalizeLookupSettings(settings);
}

export function saveLookupSettings(settings) {
  const normalized = normalizeLookupSettings(settings);
  return useStore(storeName, "readwrite", (store) => store.put(normalized, lookupSettingsKey));
}
