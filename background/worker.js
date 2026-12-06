import { lookupSentence } from "./deepseek.js";

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || !/^https?:\/\//i.test(sender.url ?? "")) {
    return;
  }

  if (message?.type === "lookupSentence") {
    lookupSentence(message.context).then(
      sendResponse,
      () => sendResponse({ status: "settings_error" }),
    );
    return true;
  }

  if (message?.type === "openDeepSeekSettings") {
    chrome.runtime.openOptionsPage().then(
      () => sendResponse({ status: "success" }),
      () => sendResponse({ status: "settings_error" }),
    );
    return true;
  }
});
