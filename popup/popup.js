const statusMessage = document.querySelector("#status");
const selectedText = document.querySelector("#selection");

async function showPageSelection() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id == null || !/^https?:\/\//i.test(tab.url ?? "")) {
      statusMessage.textContent = "请打开普通网页，再选择一段正文。";
      return;
    }

    const [selection] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => window.getSelection()?.toString().trim() ?? "",
    });

    if (!selection?.result) {
      statusMessage.textContent = "请先在网页上选中文字，再打开扩展。";
      return;
    }

    selectedText.textContent = selection.result;
    selectedText.hidden = false;
    statusMessage.hidden = true;
  } catch {
    statusMessage.textContent = "无法读取此页面。请换一个普通网页后重试。";
  }
}

showPageSelection();

document.querySelector("#open-settings").addEventListener("click", async () => {
  try {
    await chrome.runtime.openOptionsPage();
  } catch {
    statusMessage.textContent = "无法打开设置。请从扩展程序详情页打开扩展程序选项。";
    statusMessage.hidden = false;
  }
});
