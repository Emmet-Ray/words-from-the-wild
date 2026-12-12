// The verified sentence preserves the page's whitespace and selection offsets.
export function renderOriginal(target, sentence, contextText, selectionStart, selectionEnd, headword) {
  // A standalone inflected form is still useful when the heading is its lemma.
  const selected = contextText.slice(selectionStart, selectionEnd);
  target.hidden = sentence === selected && (!headword || headword === selected.toLowerCase());
  if (target.hidden) {
    target.replaceChildren();
    return;
  }

  // Only a sentence starting in this interval can contain the full selection.
  const start = contextText.indexOf(sentence, Math.max(0, selectionEnd - sentence.length));
  if (start < 0 || start > selectionStart) {
    target.textContent = sentence;
    return;
  }
  const mark = document.createElement("mark");
  mark.textContent = sentence.slice(selectionStart - start, selectionEnd - start);
  target.replaceChildren(sentence.slice(0, selectionStart - start), mark, sentence.slice(selectionEnd - start));
}
