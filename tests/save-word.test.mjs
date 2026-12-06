import assert from "node:assert/strict";
import { test } from "node:test";
import { createSavedWord } from "../background/save-word.js";

const url = "https://example.org/reading";
const lookup = {
  context: {
    contextText: "The bag is light. Turn on the light\nnow.",
    selectedText: "light",
    selectionStart: 30,
    selectionEnd: 35,
  },
  sentence: "Turn on the light now.",
  explanations: [{ label: "含义", value: "灯" }, { label: "反义词", value: null }],
  source: { url, title: "Example reading" },
};

test("keeps the verified original, exact selection, and returned explanations", () => {
  const saved = createSavedWord(lookup, url, 123);
  assert.equal(saved.word, "light");
  assert.equal(saved.original, "Turn on the light\nnow.");
  assert.equal(saved.context.text.slice(saved.context.selectionStart, saved.context.selectionEnd), "light");
  assert.deepEqual(saved.explanations, [{ label: "含义", value: "灯" }]);
  assert.deepEqual(saved.source, lookup.source);
  assert.equal(saved.savedAt, 123);
});

test("uses the same key on a second save and a different key for a different use", () => {
  const first = createSavedWord(lookup, url, 123);
  assert.equal(createSavedWord(lookup, url, 456).id, first.id);
  const other = {
    ...lookup,
    sentence: "The bag is light.",
    context: { ...lookup.context, selectionStart: 11, selectionEnd: 16 },
  };
  assert.notEqual(createSavedWord(other, url, 456).id, first.id);
});

test("refuses an unverified occurrence or a source from another origin", () => {
  assert.equal(createSavedWord({ ...lookup, sentence: "The bag is light." }, url, 123), null);
  assert.equal(createSavedWord(lookup, "https://elsewhere.example/reading", 123), null);
});
