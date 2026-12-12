import assert from "node:assert/strict";
import { test } from "node:test";
import { readOriginalSentence } from "../background/deepseek.js";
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

test("uses the model lemma without changing the original selection or duplicate key", () => {
  const sentence = "It SLAUGHTERS at design.";
  const selectedText = "SLAUGHTERS";
  const selectionStart = sentence.indexOf(selectedText);
  const selectionEnd = selectionStart + selectedText.length;
  const context = { contextText: sentence, selectedText, selectionStart, selectionEnd };
  const answer = JSON.stringify({ sentence, lemma: " Slaughter ", explanations: { meaning: "表现出色" } });
  const result = readOriginalSentence(answer, context, [{ id: "meaning", label: "含义" }]);
  const saved = createSavedWord({ ...result, context, source: lookup.source }, url, 123);
  assert.equal(saved.word, "slaughter");
  assert.equal(saved.original, sentence);
  assert.equal(saved.context.text.slice(saved.context.selectionStart, saved.context.selectionEnd), selectedText);
  assert.equal(saved.id, JSON.stringify([selectedText, sentence, url]));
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

test("uses the lowercase selection for invalid lemmas and for multi-word selections", () => {
  const sentence = "They WENT home.";
  const context = { contextText: sentence, selectedText: "WENT", selectionStart: 5, selectionEnd: 9 };
  for (const lemma of [undefined, null, {}, 12, " ", "null", "go (verb)", "去", "go\nnow"]) {
    const answer = readOriginalSentence(JSON.stringify({ sentence, lemma }), context);
    assert.equal(answer.status, "success");
    assert.equal(answer.lemma, null);
    assert.equal(createSavedWord({ ...lookup, context, sentence, lemma }, url, 123).word, "went");
  }
  assert.equal(createSavedWord({ ...lookup, context, sentence, lemma: "go" }, url, 123).word, "go");
  const phrase = { ...context, selectedText: "WENT home", selectionEnd: 14 };
  assert.equal(createSavedWord({ ...lookup, context: phrase, sentence, lemma: "go" }, url, 123).word, "went home");
});
