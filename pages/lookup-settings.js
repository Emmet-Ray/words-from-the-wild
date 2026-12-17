import { clearLookupCache } from "../data/lookup-cache.js";
import { explanationPresets, lookupSettingLimits } from "../data/fields.js";
import { readLookupSettings, saveLookupSettings } from "../data/settings.js";

const form = document.querySelector("#lookup-form");
const controls = form.querySelector("fieldset");
const presetList = form.querySelector("#explanation-presets");
const customFields = form.querySelector("#custom-fields");
const addButton = form.querySelector("#add-field");
const additionalPrompt = form.querySelector("#additional-prompt");
const status = form.querySelector("#lookup-settings-status");
const template = document.querySelector("#custom-field-template");

let savedSettings;

additionalPrompt.maxLength = lookupSettingLimits.additionalPrompt;

function addCustomField({ label = "", instructions = "" } = {}) {
  const row = template.content.firstElementChild.cloneNode(true);
  const labelInput = row.querySelector("[data-field-label]");
  const instructionsInput = row.querySelector("[data-field-instructions]");
  labelInput.value = label;
  labelInput.maxLength = lookupSettingLimits.label;
  instructionsInput.value = instructions;
  instructionsInput.maxLength = lookupSettingLimits.instructions;
  row.querySelector("[data-remove-field]").addEventListener("click", () => {
    row.remove();
    updateFeedback();
    addButton.disabled = false;
    addButton.focus();
  });
  customFields.append(row);
  addButton.disabled = customFields.children.length >= lookupSettingLimits.customFields;
  return labelInput;
}

async function loadSettings() {
  try {
    const settings = await readLookupSettings();
    for (const { id, label } of explanationPresets) {
      const choice = document.createElement("label");
      const input = document.createElement("input");
      input.type = "checkbox";
      input.value = id;
      input.checked = settings.presetIds.includes(id);
      choice.append(input, label);
      presetList.append(choice);
    }
    settings.customFields.forEach(addCustomField);
    additionalPrompt.value = settings.additionalPrompt;
    savedSettings = settings;
    updateFeedback();
    controls.disabled = false;
  } catch {
    status.textContent = "无法读取查询设置，请重新打开设置页后重试。";
  }
}

function currentSettings() {
  return {
    presetIds: Array.from(presetList.querySelectorAll("input:checked"), (input) => input.value),
    customFields: Array.from(customFields.children, (row) => ({
      label: row.querySelector("[data-field-label]").value,
      instructions: row.querySelector("[data-field-instructions]").value,
    })),
    additionalPrompt: additionalPrompt.value,
  };
}

function updateFeedback() {
  const settings = currentSettings();
  const dirty = JSON.stringify(settings) !== JSON.stringify(savedSettings);
  if (!settings.presetIds.length && !settings.customFields.length) {
    status.textContent = dirty ? "未启用解释字段，保存后只能复用已收藏的释义。" : "请至少启用一个解释字段才能请求新释义。";
  } else {
    status.textContent = dirty ? "未保存" : "";
  }
}

form.addEventListener("input", updateFeedback);
addButton.addEventListener("click", () => {
  addCustomField().focus();
  updateFeedback();
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const settings = currentSettings();
  controls.disabled = true;
  try {
    await saveLookupSettings(settings);
    savedSettings = settings;
    status.textContent = settings.presetIds.length || settings.customFields.length
      ? "已保存"
      : "已保存，暂无可用解释字段。";
  } catch (error) {
    status.textContent = error?.name === "Error" ? error.message : "无法保存查询设置，请重试。";
  } finally {
    controls.disabled = false;
  }
});

void loadSettings();

const clearCacheButton = document.querySelector("#clear-cache");
const cacheStatus = document.querySelector("#cache-status");
clearCacheButton.addEventListener("click", async () => {
  if (!window.confirm("清除本机的查询缓存？已收藏的生词会保留。")) return;
  clearCacheButton.disabled = true;
  try {
    await clearLookupCache();
    cacheStatus.textContent = "已清除查询缓存。";
  } catch {
    cacheStatus.textContent = "清除失败，请重试。";
  } finally {
    clearCacheButton.disabled = false;
  }
});
