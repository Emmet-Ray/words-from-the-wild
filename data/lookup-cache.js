import { useStore } from "./database.js";
import { normalizeSpace, occurrence, sentenceMatcher } from "./occurrence.js";

const storeName = "lookupCache";
const limit = 1000;

// Avoid storing the prompt or surrounding text in cache entries.
async function fingerprint(values) {
  const bytes = new TextEncoder().encode(JSON.stringify(values));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, "0")).join("");
}

export function settingsKey(fields, additionalPrompt) {
  return fingerprint([fields, additionalPrompt]);
}

function contextKey({ contextText, selectionStart, selectionEnd }) {
  return fingerprint([contextText, selectionStart, selectionEnd]);
}

export async function cachedLookup(context, settings) {
  const key = await contextKey(context);
  let hit = null;
  await useStore(storeName, "readwrite", store => {
    const request = store.index("selected").getAll(normalizeSpace(context.selectedText));
    request.onsuccess = () => {
      const match = sentenceMatcher(context);
      for (const entry of request.result.reverse()) {
        if (entry.settings !== settings) continue;
        const sentence = match(entry, entry.contextKey === key);
        if (!sentence) continue;
        const { id, ...record } = entry;
        // Auto-increment keys give a strict recency order, even within one millisecond.
        store.delete(id);
        store.add(record);
        hit = { status: "success", sentence, lemma: entry.lemma, explanations: entry.explanations };
        break;
      }
    };
    return request;
  });
  return hit;
}

export async function cacheLookup(context, settings, result) {
  if (result.status !== "success") return;
  const parts = occurrence(result.sentence, context);
  if (!parts) return;
  const entry = { ...parts, settings, lemma: result.lemma, explanations: result.explanations };
  return replaceCachedLookup(context, parts, entry);
}

export function forgetCachedLookup(context, sentence) {
  return replaceCachedLookup(context, occurrence(sentence, context), null);
}

async function replaceCachedLookup(context, parts, replacement) {
  const key = await contextKey(context);
  return useStore(storeName, "readwrite", store => {
    const request = store.index("selected").getAll(parts.selected);
    request.onsuccess = () => {
      const match = sentenceMatcher(context);
      for (const entry of request.result) {
        if (entry.contextKey === key || (entry.before === parts.before && entry.after === parts.after) || match(entry)) {
          store.delete(entry.id);
        }
      }
      if (!replacement) return;
      store.add({ ...replacement, contextKey: key });
      const count = store.count();
      count.onsuccess = () => {
        if (count.result > limit) {
          store.openCursor().onsuccess = event => event.target.result.delete();
        }
      };
    };
    return request;
  });
}

export function clearLookupCache() {
  return useStore(storeName, "readwrite", store => store.clear());
}
