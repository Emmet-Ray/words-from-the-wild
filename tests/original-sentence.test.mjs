import assert from "node:assert/strict";
import { test } from "node:test";
import { readOriginalSentence } from "../background/deepseek.js";

const context = {
  contextText: "The bag is light. Turn on the light.",
  selectedText: "light",
  selectionStart: 30,
  selectionEnd: 35,
};

test("accepts the original sentence containing the exact selection", () => {
  const answer = JSON.stringify({ sentence: "Turn on the light." });
  assert.deepEqual(readOriginalSentence(answer, context), {
    status: "success", sentence: "Turn on the light.", lemma: null, explanations: [],
  });
});

test("rejects a sentence containing a different occurrence of the same word", () => {
  const answer = JSON.stringify({ sentence: "The bag is light." });
  assert.deepEqual(readOriginalSentence(answer, context), { status: "wrong_occurrence" });
});

test("checks the occurrence at the selection when an entire sentence repeats", () => {
  const sentence = "Look at the light.";
  const contextText = `${sentence} ${sentence}`;
  const selectionStart = contextText.lastIndexOf("light");
  const answer = JSON.stringify({ sentence });
  assert.deepEqual(readOriginalSentence(answer, {
    contextText,
    selectionStart,
    selectionEnd: selectionStart + "light".length,
  }), { status: "success", sentence, lemma: null, explanations: [] });
});

test("accepts equivalent whitespace and returns the original page text", () => {
  const original = "Turn on the light\n\u00a0now.";
  const contextText = `🪟 Earlier: ${original} Next.`;
  const selectionStart = contextText.indexOf("light");
  const answer = JSON.stringify({ sentence: "Turn on the light now." });
  assert.deepEqual(readOriginalSentence(answer, {
    contextText,
    selectionStart,
    selectionEnd: selectionStart + "light".length,
  }), { status: "success", sentence: original, lemma: null, explanations: [] });
});

test("rejects changed punctuation, a partial selection, and unusable JSON", () => {
  const phraseContext = { ...context, selectedText: "the light", selectionStart: 26 };
  assert.deepEqual(
    readOriginalSentence('{"sentence":"Turn on the light!"}', phraseContext),
    { status: "sentence_not_in_context" },
  );
  assert.deepEqual(readOriginalSentence('{"sentence":"light"}', phraseContext), { status: "wrong_occurrence" });
  for (const answer of ['{"sentence":', "   "]) {
    assert.deepEqual(readOriginalSentence(answer, phraseContext), { status: "invalid_output" });
  }
});

test("keeps an explicit no-sentence reason distinct from an unusable response", () => {
  for (const reason of ["insufficient_context", "spans_sentences", "uncertain"]) {
    const answer = JSON.stringify({ sentence: null, reason });
    assert.deepEqual(readOriginalSentence(answer, context), { status: reason });
  }
  assert.deepEqual(readOriginalSentence('{"sentence":null}', context), { status: "uncertain" });
  assert.deepEqual(readOriginalSentence("{}", context), { status: "invalid_output" });
});

test("shows configured fields in order and ignores extra or unusable values", () => {
  const fields = [
    { id: "part_of_speech", label: "词性" },
    { id: "custom_1", label: "用法备注" },
    { id: "synonyms", label: "同义词" },
  ];
  const answer = JSON.stringify({
    sentence: "Turn on the light.",
    explanations: { custom_1: " 指室内电灯。 ", part_of_speech: "名词", synonyms: ["lamp"], extra: "ignore" },
  });
  const result = readOriginalSentence(answer, context, fields);
  assert.deepEqual(result.explanations, [
    { label: "词性", value: "名词" },
    { label: "用法备注", value: "指室内电灯。" },
    { label: "同义词", value: null },
  ]);
});

test("does not return explanations for the wrong occurrence", () => {
  const answer = JSON.stringify({
    sentence: "The bag is light.",
    explanations: { meaning: "轻的" },
  });
  assert.deepEqual(readOriginalSentence(answer, context, [{ id: "meaning", label: "含义" }]), {
    status: "wrong_occurrence",
  });
});
