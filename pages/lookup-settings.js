import { explanationPresets, lookupSettingLimits } from "../settings/fields.js";
import { readLookupSettings, saveLookupSettings } from "../settings/storage.js";

const form = document.querySelector("#lookup-form");
const controls = form.querySelector("fieldset");
const presetList = form.querySelector("#explanation-presets");
const customFields = form.querySelector("#custom-fields");
const addButton = form.querySelector("#add-field");
const additionalPrompt = form.querySelector("#additional-prompt");
const status = form.querySelector("#lookup-settings-status");
const template = document.querySelector("#custom-field-template");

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
    for (const { id, label, instructions } of explanationPresets) {
      const choice = document.createElement("label");
      choice.title = instructions;
      const input = document.createElement("input");
      input.type = "checkbox";
      input.value = id;
      input.checked = settings.presetIds.includes(id);
      choice.append(input, label);
      presetList.append(choice);
    }
    settings.customFields.forEach(addCustomField);
    additionalPrompt.value = settings.additionalPrompt;
    status.textContent = "";
    controls.disabled = false;
  } catch {
    status.textContent = "无法读取查询设置，请重新打开设置页后重试。";
  }
}

addButton.addEventListener("click", () => addCustomField().focus());

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const settings = {
    presetIds: Array.from(presetList.querySelectorAll("input:checked"), (input) => input.value),
    customFields: Array.from(customFields.children, (row) => ({
      label: row.querySelector("[data-field-label]").value,
      instructions: row.querySelector("[data-field-instructions]").value,
    })),
    additionalPrompt: additionalPrompt.value,
  };

  controls.disabled = true;
  try {
    await saveLookupSettings(settings);
    status.textContent = "已保存查询设置，下次查询时生效。";
  } catch (error) {
    status.textContent = error?.name === "Error" ? error.message : "无法保存查询设置，请重试。";
  } finally {
    controls.disabled = false;
  }
});

void loadSettings();
