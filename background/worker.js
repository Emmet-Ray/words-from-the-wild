import { lookupSentence } from "./lookup.js";
import { saveLookupResult } from "./save-word.js";

const appUrl = chrome.runtime.getURL("pages/index.html");
let navigation = Promise.resolve();

function openPage(page) {
  const next = navigation.then(async () => {
    const url = `${appUrl}#${page}`;
    const [tab] = await chrome.tabs.query({ url: `${appUrl}*` });
    if (tab?.id == null) {
      await chrome.tabs.create({ url });
      return;
    }

    await chrome.tabs.update(tab.id, tab.url === url ? { active: true } : { url, active: true });
    await chrome.windows.update(tab.windowId, { focused: true });
  });
  navigation = next.catch(() => {});
  return next;
}

chrome.action.onClicked.addListener(() => {
  void openPage("words");
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || !/^https?:\/\//i.test(sender.url ?? "")) {
    return;
  }

  if (message?.type === "lookupSentence") {
    lookupSentence(message, sender.url).then(
      sendResponse,
      () => sendResponse({ status: "settings_error" }),
    );
    return true;
  }

  if (message?.type === "saveWord") {
    saveLookupResult(message, sender.url).then(
      (result) => {
        sendResponse(result);
        if (result.status === "saved" || result.status === "updated") {
          void chrome.runtime.sendMessage({ type: "wordsChanged" }).catch(() => {});
        }
      },
      () => sendResponse({ status: "save_error" }),
    );
    return true;
  }

  if (message?.type === "openLookupSettings") {
    openPage("settings").then(
      () => sendResponse({ status: "success" }),
      () => sendResponse({ status: "settings_error" }),
    );
    return true;
  }
});
