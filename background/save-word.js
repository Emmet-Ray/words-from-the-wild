import { forgetCachedLookup } from "../data/lookup-cache.js";
import { normalizeSpace, occurrence } from "../data/occurrence.js";
import { saveWord, updateExplanations } from "../data/words.js";
import { hasValidSelection, maxContextLength, normalizeLemma, verifyOriginalSentence } from "./source.js";

export function createSavedWord({ context, sentence, lemma, explanations, source }, senderUrl, savedAt) {
  if (!hasValidSelection(context) || context.contextText.length > maxContextLength ||
      !Array.isArray(explanations) || typeof source?.url !== "string") return null;

  const original = verifyOriginalSentence(sentence, context);
  if (original.status !== "success") return null;

  const fields = [];
  for (const field of explanations) {
    if (typeof field?.label === "string" && typeof field.value === "string" &&
        field.label.trim() && field.value.trim()) {
      fields.push({ label: field.label.trim(), value: field.value.trim() });
    }
  }
  if (!fields.length) return null;

  let page;
  try {
    page = new URL(source.url);
    if (!["http:", "https:"].includes(page.protocol) || page.origin !== new URL(senderUrl).origin) return null;
  } catch {
    return null;
  }
  const { selectedText, contextText, selectionStart, selectionEnd } = context;
  const key = [selectedText, original.sentence, page.href];
  // Existing IDs did not distinguish two uses of the same word in one sentence.
  if (original.sentence.indexOf(selectedText) !== original.sentence.lastIndexOf(selectedText)) {
    key.push(occurrence(original.sentence, context).before.length);
  }
  return {
    id: JSON.stringify(key),
    selected: normalizeSpace(selectedText),
    word: normalizeLemma(lemma, selectedText) ?? selectedText.toLowerCase(),
    original: original.sentence,
    context: { text: contextText, selectionStart, selectionEnd },
    explanations: fields,
    source: {
      url: page.href,
      title: (typeof source.title === "string" && source.title.trim()) || page.hostname,
    },
    savedAt,
  };
}

export async function saveLookupResult(lookup, senderUrl) {
  const entry = createSavedWord(lookup, senderUrl, Date.now());
  if (!entry) return { status: "invalid_save" };
  let status;
  if (lookup.updateId !== undefined) {
    if (typeof lookup.updateId !== "string") return { status: "invalid_save" };
    const updated = await updateExplanations(lookup.updateId, lookup.context, entry.source.url, entry.explanations);
    if (!updated) return { status: "stale_save" };
    status = "updated";
  } else {
    status = await saveWord(entry) ? "saved" : "already_saved";
  }
  // Once saved, only the collection should retain this result.
  await forgetCachedLookup(lookup.context, entry.original).catch(() => {});
  return { status };
}
