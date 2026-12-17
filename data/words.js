import { useStore } from "./database.js";
import {
  historyKeys, normalizeSpace, occurrence, sameSource, savedOccurrence, savedSentenceMatcher,
} from "./occurrence.js";

const storeName = "savedWords";
const historyLimit = 3;

export async function findOtherContexts(context, result) {
  const keys = historyKeys(context.selectedText, result.lemma);
  const groups = await Promise.all(keys.map(key =>
    useStore(storeName, "readonly", store => store.index("historyKeys").getAll(key))));
  const entries = groups.flat().sort((a, b) => b.savedAt - a.savedAt);
  if (!entries.length) return null;

  const matchesCurrent = savedSentenceMatcher(context);
  const current = result.sentence && JSON.stringify(occurrence(result.sentence, context));
  const seen = new Set();
  const examples = [];
  for (const entry of entries) {
    if (matchesCurrent(entry)) continue;
    const parts = savedOccurrence(entry);
    if (!parts) continue;
    // Keep the most recent source per occurrence, including words indexed twice.
    const key = JSON.stringify(parts);
    if (key === current || seen.has(key)) continue;
    seen.add(key);
    if (examples.length === historyLimit) continue;
    const fields = entry.explanations;
    const field = fields.find(f => f.label === "上下文释义") ?? fields.find(f => f.label === "含义") ?? fields[0];
    examples.push({ ...parts, field, source: entry.source });
  }
  return seen.size ? { count: seen.size, examples } : null;
}

export async function findSavedLookup(context, url) {
  const entries = await useStore(storeName, "readonly", store =>
    store.index("selected").getAll(normalizeSpace(context.selectedText)));
  if (!entries.length) return null;
  const match = savedSentenceMatcher(context);
  let otherSource = null;
  for (const entry of entries.sort((a, b) => b.savedAt - a.savedAt)) {
    const sentence = match(entry);
    if (!sentence || !entry.explanations.some(field => field.value?.trim())) continue;
    const result = { status: "success", sentence, lemma: entry.word, explanations: entry.explanations };
    if (sameSource(entry.source.url, url)) return { ...result, savedId: entry.id };
    otherSource ??= { ...result, savedElsewhere: true };
  }
  return otherSource;
}

// Check the original selection and source again inside the write transaction.
// An old card must never recreate a deleted entry or overwrite another use.
export async function updateExplanations(id, context, url, explanations) {
  const match = savedSentenceMatcher(context);
  let updated = false;
  await useStore(storeName, "readwrite", store => {
    const request = store.get(id);
    request.onsuccess = () => {
      const entry = request.result;
      if (!entry || !sameSource(entry.source.url, url) || !match(entry)) return;
      store.put({ ...entry, explanations, revision: (entry.revision ?? 0) + 1 });
      updated = true;
    };
    return request;
  });
  return updated;
}

export async function saveWord(entry) {
  // A repeat save can supply a missing lemma without replacing the original notes.
  let changed = false;
  await useStore(storeName, "readwrite", (store) => {
    const request = store.get(entry.id);
    request.onsuccess = () => {
      const existing = request.result;
      if (!existing) {
        store.add({ ...entry, historyKeys: historyKeys(entry.selected, entry.word) });
        changed = true;
        return;
      }
      const { text, selectionStart, selectionEnd } = existing.context;
      const selected = text.slice(selectionStart, selectionEnd).toLowerCase();
      if (existing.word.toLowerCase() === selected && entry.word !== selected) {
        store.put({ ...existing, word: entry.word, historyKeys: historyKeys(existing.selected, entry.word) });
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
