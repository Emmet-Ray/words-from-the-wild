export const maxContextLength = 5000;

// A lemma is optional metadata, never a replacement for the actual selection.
const singleWord = /^\p{L}[\p{L}\p{M}]*(?:[-'’]\p{L}[\p{L}\p{M}]*)*$/u;

export function normalizeLemma(value, selectedText) {
  if (typeof value !== "string" || !singleWord.test(selectedText)) return null;
  const lemma = value.trim().toLowerCase();
  if (!singleWord.test(lemma) || lemma === "null") return null;
  if (/^[a-z'’-]+$/i.test(selectedText) && !/^[a-z'’-]+$/i.test(lemma)) return null;
  return lemma;
}

export function hasValidSelection(context) {
  const { contextText, selectedText, selectionStart, selectionEnd } = context ?? {};
  return typeof contextText === "string" &&
    typeof selectedText === "string" && selectedText.trim().length > 0 &&
    Number.isInteger(selectionStart) && Number.isInteger(selectionEnd) &&
    selectionStart >= 0 && selectionEnd <= contextText.length &&
    contextText.slice(selectionStart, selectionEnd) === selectedText;
}

function matchAtSelection(text, candidate, context, offsets) {
  for (let index = text.indexOf(candidate); index !== -1; index = text.indexOf(candidate, index + 1)) {
    const start = offsets?.[index] ?? index;
    if (start > context.selectionStart) break;
    const endIndex = index + candidate.length;
    const end = offsets?.[endIndex] ?? endIndex;
    if (end >= context.selectionEnd) return context.contextText.slice(start, end);
  }
  return null;
}

function indexWhitespace(text) {
  const offsets = [0];
  const normalized = text.replace(/\s+|\S/g, (part) => {
    // Map each normalized UTF-16 boundary back to the original text.
    offsets.push(offsets.at(-1) + part.length);
    return part.trim() ? part : " ";
  });
  return { normalized, offsets };
}

export function verifyOriginalSentence(sentence, context) {
  if (typeof sentence !== "string" || !sentence.trim()) return { status: "invalid_output" };
  const candidate = sentence.trim();
  const exact = matchAtSelection(context.contextText, candidate, context);
  if (exact) return { status: "success", sentence: exact };

  const { normalized, offsets } = indexWhitespace(context.contextText);
  const normalizedCandidate = candidate.replace(/\s+/g, " ");
  const original = matchAtSelection(normalized, normalizedCandidate, context, offsets);
  if (original) return { status: "success", sentence: original };

  return { status: normalized.includes(normalizedCandidate) ? "wrong_occurrence" : "sentence_not_in_context" };
}
