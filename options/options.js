import { clearDeepSeekApiKey, readDeepSeekApiKey, saveDeepSeekApiKey } from "../storage/deepseek-key.js";

const form = document.querySelector("#key-form");
const fields = form.querySelector("fieldset");
const keyInput = document.querySelector("#api-key");
const clearButton = document.querySelector("#clear-key");
const status = document.querySelector("#key-status");

function showKeyState(hasKey) {
  clearButton.disabled = !hasKey;
  status.textContent = hasKey ? "已保存 DeepSeek API Key。" : "尚未设置 DeepSeek API Key。";
}

async function loadKeyState() {
  try {
    showKeyState(Boolean(await readDeepSeekApiKey()));
  } catch {
    status.textContent = "无法读取设置。请重新打开设置页后重试。";
  } finally {
    fields.disabled = false;
  }
}

async function changeKey(action, hasKey) {
  fields.disabled = true;
  try {
    await action();
    keyInput.value = "";
    showKeyState(hasKey);
    if (!hasKey) status.textContent = "已清除 DeepSeek API Key。";
  } catch {
    status.textContent = "无法更新设置。请重试。";
  } finally {
    fields.disabled = false;
    keyInput.focus();
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const key = keyInput.value.trim();
  if (!key || /\s/u.test(key)) {
    status.textContent = "请输入 DeepSeek API Key，密钥内不能包含空白。";
    keyInput.focus();
    return;
  }
  void changeKey(() => saveDeepSeekApiKey(key), true);
});

clearButton.addEventListener("click", () => {
  void changeKey(clearDeepSeekApiKey, false);
});

void loadKeyState();
