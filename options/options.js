import { clearDeepSeekApiKey, readDeepSeekApiKey, saveDeepSeekApiKey } from "../storage/settings.js";

const form = document.querySelector("#key-form");
const fields = form.querySelector("fieldset");
const keyInput = document.querySelector("#api-key");
const keyState = document.querySelector("#key-state");
const saveButton = document.querySelector("#save-key");
const replaceButton = document.querySelector("#replace-key");
const cancelButton = document.querySelector("#cancel-key");
const clearButton = document.querySelector("#clear-key");
const status = document.querySelector("#key-status");

let configured = false;

function setKeyEditor(editing) {
  keyInput.value = "";
  keyInput.readOnly = !editing;
  keyInput.required = editing;
  keyInput.placeholder = editing ? "输入 DeepSeek API Key" : "••••••••••••";
  saveButton.hidden = !editing;
  replaceButton.hidden = editing;
  cancelButton.hidden = !configured || !editing;
  clearButton.hidden = editing;
}

function showKeyState(hasKey) {
  configured = hasKey;
  keyState.textContent = configured ? "已设置" : "未设置";
  setKeyEditor(!configured);
}

async function loadKeyState() {
  try {
    showKeyState(Boolean(await readDeepSeekApiKey()));
    status.textContent = "";
    fields.disabled = false;
  } catch {
    status.textContent = "无法读取设置。请重新打开设置页后重试。";
  }
}

async function changeKey(action, hasKey) {
  fields.disabled = true;
  try {
    await action();
    showKeyState(hasKey);
    status.textContent = hasKey ? "已保存 DeepSeek API Key。" : "已清除 DeepSeek API Key。";
  } catch {
    status.textContent = "无法更新设置。请重试。";
  } finally {
    fields.disabled = false;
    const focusTarget = keyInput.readOnly ? replaceButton : keyInput;
    focusTarget.focus();
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (keyInput.readOnly) return;
  const key = keyInput.value.trim();
  if (!key || /\s/u.test(key)) {
    status.textContent = "请输入 DeepSeek API Key，密钥内不能包含空白。";
    keyInput.focus();
    return;
  }
  void changeKey(() => saveDeepSeekApiKey(key), true);
});

replaceButton.addEventListener("click", () => {
  setKeyEditor(true);
  status.textContent = "";
  keyInput.focus();
});

cancelButton.addEventListener("click", () => {
  setKeyEditor(false);
  status.textContent = "";
  replaceButton.focus();
});

clearButton.addEventListener("click", () => {
  void changeKey(clearDeepSeekApiKey, false);
});

void loadKeyState();
