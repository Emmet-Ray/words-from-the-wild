import assert from "node:assert/strict";
import { test } from "node:test";
import { sortWords } from "../pages/sort-words.js";

test("switching sort order preserves the newest-first list and distinct uses of a word", () => {
  const newest = { word: "light", original: "Turn on the light." };
  const middle = { word: "carry", original: "I carry my bag." };
  const oldest = { word: "light", original: "The bag is light." };
  const entries = [newest, middle, oldest];

  assert.deepEqual(sortWords(entries, "alphabetical"), [middle, newest, oldest]);
  assert.deepEqual(sortWords(entries, "oldest"), [oldest, middle, newest]);
  assert.deepEqual(sortWords(entries, "recent"), [newest, middle, oldest]);
});
