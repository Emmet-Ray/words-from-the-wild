import assert from "node:assert/strict";
import { test } from "node:test";
import { lookupSentence, readOriginalSentence } from "../background/deepseek.js";

const sentence = "You could get shedtone of Internet points.";
const selectedText = "shedtone";
const selectionStart = sentence.indexOf(selectedText);
const context = { contextText: sentence, selectedText, selectionStart, selectionEnd: selectionStart + selectedText.length };
const fields = [{ id: "contextual_meaning", label: "上下文释义" }];

test("missing, misnamed and unusable explanations are not successful lookups", () => {
  for (const explanations of [undefined, {}, { meaning: "大量" }, ...[null, "  ", ["大量"]].map(
    contextual_meaning => ({ contextual_meaning }),
  )]) {
    const answer = JSON.stringify({ sentence, explanations });
    assert.deepEqual(readOriginalSentence(answer, context, fields), { status: "empty_explanations" });
  }
});

// Supply local settings and a dummy key without opening a browser database.
function stubLookup(t, responses) {
  const settings = { presetIds: ["contextual_meaning"], customFields: [], additionalPrompt: "" };
  globalThis.indexedDB = {
    open() {
      const request = { result: {
        close() {},
        transaction() {
          const tx = { objectStore: () => ({
            get: key => ({ result: key === "lookupSettings" ? settings : "test-key" }),
          }) };
          queueMicrotask(() => tx.oncomplete());
          return tx;
        },
      } };
      queueMicrotask(() => request.onsuccess());
      return request;
    },
  };
  t.after(() => { delete globalThis.indexedDB; });
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    const content = JSON.stringify({ sentence, explanations: responses[calls++] });
    return Response.json({ choices: [{ finish_reason: "stop", message: { content } }] });
  });
  return () => calls;
}

test("a single retry can recover the contextual meaning", async t => {
  const calls = stubLookup(t, [{}, { contextual_meaning: "大量" }]);
  const result = await lookupSentence(context);
  assert.equal(result.status, "success");
  assert.deepEqual(result.explanations, [{ label: "上下文释义", value: "大量" }]);
  assert.equal(calls(), 2);
});

test("two empty replies stop automatic retries and report the problem", async t => {
  const calls = stubLookup(t, [{ contextual_meaning: null }, {}]);
  assert.deepEqual(await lookupSentence(context), { status: "empty_explanations" });
  assert.equal(calls(), 2);
});
