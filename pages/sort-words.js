const collator = new Intl.Collator("zh-CN", { sensitivity: "base", numeric: true });

// listWords returns newest first. Keep that order for equal headwords.
export function sortWords(words, order) {
  if (order === "oldest") return [...words].reverse();
  if (order === "alphabetical") return [...words].sort((a, b) => collator.compare(a.word, b.word));
  return words;
}
