// Keep case and punctuation. Only layout whitespace may vary across pages.
export function normalizeSpace(text) {
  return text.replace(/\s+/g, " ");
}

// These looser keys are for suggestions only, never for reusing an answer.
export function historyKeys(selected, lemma) {
  const spelling = normalizeSpace(selected).toLowerCase();
  const headword = lemma && normalizeSpace(lemma).toLowerCase();
  return headword && headword !== spelling ? [spelling, headword] : [spelling];
}

// Split the verified sentence at the selected occurrence, not at its first
// matching word. These three strings are all the source text the cache needs.
export function occurrence(sentence, { contextText, selectionStart, selectionEnd }) {
  const start = contextText.indexOf(sentence, Math.max(0, selectionEnd - sentence.length));
  if (start < 0 || start > selectionStart) return null;
  return {
    selected: normalizeSpace(contextText.slice(selectionStart, selectionEnd)),
    before: normalizeSpace(contextText.slice(start, selectionStart)),
    after: normalizeSpace(contextText.slice(selectionEnd, start + sentence.length)),
  };
}

export function savedOccurrence({ original, context }) {
  return occurrence(original, { ...context, contextText: context.text });
}

export function savedSentenceMatcher(current) {
  const match = sentenceMatcher(current);
  return (entry) => {
    const { original, context } = entry;
    if (current.contextText === context.text && current.selectionStart === context.selectionStart &&
        current.selectionEnd === context.selectionEnd) return original;
    return match(savedOccurrence(entry));
  };
}

export function indexWhitespace(text) {
  const offsets = [0];
  const normalized = text.replace(/\s+|\S/g, (part) => {
    // Map each normalized UTF-16 boundary back to the original text.
    offsets.push(offsets.at(-1) + part.length);
    return part.trim() ? part : " ";
  });
  return { normalized, offsets };
}

// Match both sides at the exact selection and return the current page's spacing.
// A standalone heading like "light" must not match "Turn on the light.".
export function sentenceMatcher(context) {
  const { contextText, selectionStart, selectionEnd } = context;
  const left = indexWhitespace(contextText.slice(0, selectionStart));
  const right = indexWhitespace(contextText.slice(selectionEnd));
  const selected = normalizeSpace(context.selectedText);
  return (parts, identicalContext = false) => {
    if (!parts || parts.selected !== selected ||
        !left.normalized.endsWith(parts.before) || !right.normalized.startsWith(parts.after)) return null;
    const start = left.offsets[left.normalized.length - parts.before.length];
    const end = selectionEnd + right.offsets[parts.after.length];
    const sentence = contextText.slice(start, end);
    // An exact replay can reuse even an unpunctuated span of rolling captions.
    if (identicalContext) return sentence;
    const prefix = contextText.slice(0, start);
    const suffix = contextText.slice(end);
    if (prefix.trim() && !/(?:[.!?。！？…]["'”’)]*|\n)\s*$/u.test(prefix)) return null;
    if (suffix.trim() && !/^[^\S\n]*\n/.test(suffix) && !/[.!?。！？…]["'”’)]*$/u.test(sentence)) return null;
    return sentence;
  };
}

export function sameSource(first, second) {
  if (first === second) return true;
  const a = new URL(first);
  const b = new URL(second);
  if (a.origin !== b.origin || !["www.youtube.com", "youtube.com"].includes(a.hostname)) return false;
  if (a.pathname === "/watch" && b.pathname === "/watch") {
    return !!a.searchParams.get("v") && a.searchParams.get("v") === b.searchParams.get("v");
  }
  return /^\/(shorts|live|embed)\//.test(a.pathname) && a.pathname === b.pathname;
}
