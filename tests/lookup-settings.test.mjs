import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultLookupSettings, getExplanationFields, normalizeLookupSettings } from "../lookup/settings.js";

test("the default explains meaning and allows disabling every explanation", () => {
  assert.deepEqual(getExplanationFields(defaultLookupSettings).map(({ id }) => id), ["meaning"]);
  const settings = normalizeLookupSettings({ ...defaultLookupSettings, presetIds: [] });
  assert.deepEqual(getExplanationFields(settings), []);
});

test("normalizes a custom field and sends selected presets and instructions in order", () => {
  const settings = normalizeLookupSettings({
    presetIds: ["part_of_speech", "meaning", "meaning"],
    customFields: [{ label: " 用法备注 ", instructions: " 说出常见搭配 " }],
    additionalPrompt: " 使用英文 ",
  });
  const fields = getExplanationFields(settings);
  assert.deepEqual(fields.map(({ id }) => id), ["meaning", "part_of_speech", "custom_1"]);
  assert.deepEqual(fields.at(-1), { id: "custom_1", label: "用法备注", instructions: "说出常见搭配" });
  assert.equal(settings.additionalPrompt, "使用英文");
});

test("protects fixed source labels and rejects duplicate active fields", () => {
  const withLabel = (label) => ({
    ...defaultLookupSettings,
    customFields: [{ label, instructions: "" }],
  });
  assert.throws(() => normalizeLookupSettings(withLabel("原文")), /已使用/);
  assert.throws(() => normalizeLookupSettings(withLabel("含义")), /已使用/);
  assert.doesNotThrow(() => normalizeLookupSettings({ ...withLabel("含义"), presetIds: [] }));
});
