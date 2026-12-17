import assert from "node:assert/strict";
import { test } from "node:test";
import { occurrence, sameSource, sentenceMatcher } from "../data/occurrence.js";

function select(contextText, selectedText, selectionStart = contextText.indexOf(selectedText)) {
  return { contextText, selectedText, selectionStart, selectionEnd: selectionStart + selectedText.length };
}

test("a phrase is matched across line wraps with current whitespace and punctuation preserved", () => {
  const sentence = "Please take a closer look now.";
  const parts = occurrence(sentence, select(sentence, "closer look"));
  const current = "Please take\na closer   look\nnow.";
  assert.equal(sentenceMatcher(select("Before. " + current + " After.", "closer   look"))(parts), current);
  assert.equal(sentenceMatcher(select(sentence.replace(".", "!"), "closer look"))(parts), null);
});

test("standalone words and embedded sentences do not override a different use", () => {
  const parts = occurrence("light", select("light", "light"));
  assert.equal(sentenceMatcher(select("a light bag", "light"))(parts), null);
  const sentence = "light it.";
  const phrase = occurrence(sentence, select(sentence, "light"));
  assert.equal(sentenceMatcher(select("Do not light it.", "light"))(phrase), null);
  assert.equal(sentenceMatcher(select("light it.\nNext.", "light"))(phrase), sentence);
});

test("the selection distinguishes identical words within a sentence and repeated sentences", () => {
  const sentence = "I saw her saw.";
  const parts = occurrence(sentence, select(sentence, "saw", sentence.lastIndexOf("saw")));
  assert.equal(sentenceMatcher(select(sentence, "saw"))(parts), null);
  const repeated = sentence + " " + sentence;
  assert.equal(sentenceMatcher(select(repeated, "saw", repeated.lastIndexOf("saw")))(parts), sentence);
});

test("only matching video IDs share a YouTube source across time links", () => {
  const video = "https://www.youtube.com/watch?v=example&t=30s";
  assert.equal(sameSource(video, video.replace("30s", "32s")), true);
  assert.equal(sameSource(video, video.replace("example", "different")), false);
  assert.equal(sameSource("https://example.org/?a", "https://example.org/?b"), false);
});
