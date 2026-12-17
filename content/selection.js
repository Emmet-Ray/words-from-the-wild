const widget = document.createElement("div");
widget.lang = "zh-CN";
widget.hidden = true;

const shadow = widget.attachShadow({ mode: "open" });
shadow.innerHTML = `
  <style>
    :host {
      all: initial;
      position: fixed;
      z-index: 2147483647;
      color: #193a33;
      font: 14px/1.6 system-ui, "PingFang SC", "Microsoft YaHei", sans-serif;
      text-align: left;
    }

    :host([hidden]), [hidden] { display: none !important; }
    * { box-sizing: border-box; }

    button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 7px 14px;
      border: 0;
      border-radius: 8px;
      background: #176555;
      color: #fff;
      cursor: pointer;
      font: 600 14px/1.5 system-ui, sans-serif;
    }

    button:hover { background: #104d41; }
    button:disabled { opacity: .65; cursor: default; }
    :focus-visible { outline: 2px solid #176555; outline-offset: 2px; }

    svg {
      width: 17px;
      height: 17px;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      fill: none;
    }

    #query { border-radius: 18px; box-shadow: 0 2px 10px #103f3833; }

    section {
      display: flex;
      flex-direction: column;
      width: min(368px, calc(100vw - 20px));
      max-height: min(440px, 70vh);
      overflow: auto;
      padding: 16px 18px;
      border: 1px solid #d7e3dc;
      border-radius: 15px;
      background: #fff;
      box-shadow: 0 6px 30px #103f3829, 0 2px 6px #103f3814;
      overflow-wrap: anywhere;
      overscroll-behavior: contain;
    }

    header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 10px;
    }

    h2 {
      margin: 0;
      font: 600 23px/1.3 Georgia, "Songti SC", serif;
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      overflow: hidden;
    }

    #close {
      flex: none;
      padding: 7px;
      margin-right: -6px;
      background: transparent;
      color: #536961;
    }

    #close:hover { background: #e6f1eb; }
    #result { min-height: 48px; overflow: auto; }
    #lookup-status, dl, dd, p { margin: 0; }
    #lookup-status { color: #536961; }
    dl > div + div { margin-top: 10px; }
    dt { color: #536961; font-size: 13px; }
    dd { margin-top: 1px; white-space: pre-wrap; font-size: 15px; }

    footer { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
    footer:has(button:not([hidden]), #save-status:not(:empty)) { margin-top: 14px; }
    #save-status { color: #176555; font-size: 13px; }
  </style>
  <button type="button" id="query" aria-controls="preview" aria-expanded="false">
    <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/></svg>查询
  </button>
  <section id="preview" aria-label="查询结果" tabindex="-1" hidden>
    <header>
      <h2 dir="auto"></h2>
      <button type="button" id="close" aria-label="关闭查询结果" title="关闭 (Esc)">
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 5l14 14M5 19 19 5"/></svg>
      </button>
    </header>
    <div id="result" aria-live="polite">
      <p id="lookup-status"></p>
      <dl id="explanations" aria-label="解释字段" hidden></dl>
    </div>
    <footer>
      <button type="button" id="open-lookup-settings" hidden>查询设置</button>
      <button type="button" id="retry-lookup" hidden>重新识别</button>
      <button type="button" id="save-word" hidden>保存生词</button>
      <p id="save-status" role="status"></p>
    </footer>
  </section>
`;
document.documentElement.append(widget);

const queryButton = shadow.querySelector("#query");
const closeButton = shadow.querySelector("#close");
const heading = shadow.querySelector("h2");
const resultBody = shadow.querySelector("#result");
const preview = shadow.querySelector("#preview");
const lookupStatus = shadow.querySelector("#lookup-status");
const explanations = shadow.querySelector("#explanations");
const settingsButton = shadow.querySelector("#open-lookup-settings");
const retryButton = shadow.querySelector("#retry-lookup");
const saveButton = shadow.querySelector("#save-word");
const saveStatus = shadow.querySelector("#save-status");
const gap = 8;

let selectedRange = null;
let capturedSelection = null;
let selecting = false;
let updateFrame = 0;
let lookupRequest = 0;
let retryContext = null;
let saveDraft = null;

const lookupMessages = {
  invalid_selection: "请重新划选网页正文。",
  selection_too_long: "选区太长，请缩小选区再试。",
  missing_key: "请先设置 DeepSeek API Key。",
  no_explanation_fields: "请在查询设置里至少启用一个解释字段。",
  settings_error: "无法读取查询设置。请打开设置后重试。",
  timeout: "DeepSeek 响应超时，请稍后重试。",
  network_error: "无法连接 DeepSeek，请检查网络后重试。",
  invalid_output: "DeepSeek 未返回可读取的原句。",
  empty_explanations: "DeepSeek 没有返回可显示的释义，请重新查询。",
  truncated_output: "DeepSeek 返回的原句被截断。",
  wrong_occurrence: "DeepSeek 返回的句子没有覆盖你选中的位置。",
  sentence_not_in_context: "DeepSeek 返回的句子与网页原文不符。",
  insufficient_context: "DeepSeek 判断当前上下文不足以确定完整原句。",
  spans_sentences: "选区跨了多个句子，请选中同一句里的单词或词组。",
  uncertain: "DeepSeek 未能确定原句的边界。",
  filtered_output: "DeepSeek 未返回可显示的结果，请换一个选区。",
};

const retryableStatuses = new Set([
  "timeout", "network_error", "invalid_output", "truncated_output",
  "wrong_occurrence", "sentence_not_in_context", "uncertain", "empty_explanations",
]);

const deepSeekErrors = {
  401: "DeepSeek 未接受当前密钥，请检查设置。",
  402: "DeepSeek 账户余额不足，请检查账户。",
  429: "DeepSeek 请求过于频繁，请稍后重试。",
};

function setPreviewOpen(open) {
  const returnFocus = !open && preview.contains(shadow.activeElement);
  if (!open) {
    lookupRequest += 1;
    retryContext = null;
    resetSave();
  }
  preview.hidden = !open;
  queryButton.hidden = open;
  queryButton.setAttribute("aria-expanded", String(open));
  if (returnFocus && !widget.hidden) queryButton.focus({ preventScroll: true });
}

// Dynamic text may disappear before the user clicks Query or retries.
function showCapturedSelection(range, { context, source, container, onDismiss }) {
  clearSelection();
  selecting = false;
  selectedRange = range;
  capturedSelection = { context, source, container, onDismiss, rect: range.getBoundingClientRect() };
  positionWidget();
}

function clearSelection(event) {
  cancelAnimationFrame(updateFrame);
  updateFrame = 0;
  const dismissed = capturedSelection;
  capturedSelection = null;
  selectedRange = null;
  widget.hidden = true;
  setPreviewOpen(false);
  dismissed?.onDismiss(event);
}

function positionWidget() {
  if (!selectedRange) return;

  let rect = selectedRange.getBoundingClientRect();
  if (capturedSelection) {
    if (rect.width) capturedSelection.rect = rect;
    else rect = capturedSelection.rect;
  }
  const { clientWidth: width, clientHeight: height } = document.documentElement;
  const outsideViewport = rect.bottom <= 0 || rect.top >= height ||
    rect.right <= 0 || rect.left >= width;
  widget.hidden = outsideViewport || (!rect.width && !rect.height);
  if (widget.hidden) return;

  const container = capturedSelection?.container;
  const bounds = container?.isConnected ? container.getBoundingClientRect() : rect;
  const below = bounds.bottom + gap;
  const roomBelow = height - below - gap;
  const roomAbove = bounds.top - gap * 2;
  if (!preview.hidden) {
    // Keep actions reachable when a long result would otherwise cover the selection.
    const room = Math.max(roomAbove, roomBelow);
    preview.style.maxHeight = `min(440px, 70vh, ${Math.max(200, room)}px)`;
  }
  const anchorLeft = preview.hidden ? rect.right - queryButton.offsetWidth : rect.left;
  const maxLeft = width - widget.offsetWidth - gap;
  const left = Math.max(gap, Math.min(anchorLeft, maxLeft));
  const preferAbove = container && widget.offsetHeight <= roomAbove;
  const top = !preferAbove && (widget.offsetHeight <= roomBelow || roomBelow >= roomAbove)
    ? Math.min(below, height - widget.offsetHeight - gap)
    : Math.max(gap, bounds.top - widget.offsetHeight - gap);

  widget.style.left = `${left}px`;
  widget.style.top = `${top}px`;
}

function updateSelection() {
  const selection = window.getSelection();
  if (selecting || selection?.anchorNode?.getRootNode() === shadow) return;

  const text = selection?.toString().trim();
  if (!text || !selection.rangeCount) {
    clearSelection();
    return;
  }

  const range = selection.getRangeAt(0);
  if (selectedRange &&
      range.startContainer === selectedRange.startContainer &&
      range.startOffset === selectedRange.startOffset &&
      range.endContainer === selectedRange.endContainer &&
      range.endOffset === selectedRange.endOffset) return;

  selectedRange = range.cloneRange();
  setPreviewOpen(false);
  positionWidget();
}

function scheduleSelectionUpdate() {
  if (capturedSelection || selecting || updateFrame) return;
  updateFrame = requestAnimationFrame(() => {
    updateFrame = 0;
    updateSelection();
  });
}

document.addEventListener("pointerdown", (event) => {
  if (!event.isPrimary || event.button !== 0 || event.composedPath().includes(widget)) return;
  selecting = true;
  clearSelection(event);
}, true);

function finishSelection(event) {
  if (!event.isPrimary || !selecting) return;
  selecting = false;
  scheduleSelectionUpdate();
}

window.addEventListener("pointerup", finishSelection, true);
window.addEventListener("pointercancel", finishSelection, true);
window.addEventListener("blur", () => { selecting = false; });
document.addEventListener("selectionchange", scheduleSelectionUpdate);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") clearSelection();
});
window.addEventListener("scroll", positionWidget, true);
window.addEventListener("resize", positionWidget);
document.addEventListener("fullscreenchange", () => {
  (document.fullscreenElement ?? document.documentElement).append(widget);
  positionWidget();
});
// In fullscreen the popover lives inside the player.
for (const type of ["pointerdown", "mousedown", "click", "dblclick"]) {
  widget.addEventListener(type, (event) => event.stopPropagation());
}

function contextForRetry(result, context) {
  if (!context) return null;
  if (result?.status === "insufficient_context" && selectedRange && !capturedSelection) {
    const expanded = captureSelectionContext(selectedRange, { expanded: true });
    return expanded && expanded.selectedText === context.selectedText &&
      (expanded.contextText !== context.contextText || expanded.selectionStart !== context.selectionStart)
      ? expanded
      : null;
  }
  if (retryableStatuses.has(result?.status) ||
      (result?.status === "api_error" && (result.code === 429 || result.code >= 500))) {
    return context;
  }
  return null;
}

function showLookupResult(result, context, source) {
  const success = result?.status === "success";
  const apiError = result?.status === "api_error";
  const needsContext = result?.status === "insufficient_context";
  showExplanations(success ? result.explanations ?? [] : []);
  if (success) {
    const { sentence, lemma, explanations: fields } = result;
    saveDraft = { context, sentence, lemma, explanations: fields, source };
    saveButton.hidden = false;
  }
  lookupStatus.hidden = success;
  if (!success) {
    lookupStatus.textContent = apiError
      ? deepSeekErrors[result.code] ?? `DeepSeek 请求失败（HTTP ${result.code}）。请稍后重试。`
      : lookupMessages[result?.status] ?? "无法启动查询，请刷新网页后重试。";
  }
  settingsButton.hidden = result?.status !== "missing_key" && result?.status !== "no_explanation_fields" &&
    result?.status !== "settings_error" && !(apiError && result.code === 401);
  retryContext = contextForRetry(result, context);
  retryButton.hidden = !retryContext;
  retryButton.textContent = needsContext ? "扩大上下文重试" : "重新识别";
  if (result?.status === "empty_explanations") retryButton.textContent = "重新查询";
  if (needsContext && !retryContext) {
    lookupStatus.textContent += " 选区附近没有更多可用正文，请换一个选区。";
  }
}

function showExplanations(fields) {
  const entries = fields.filter(({ value }) => value?.trim()).map(({ label, value }) => {
    const entry = document.createElement("div");
    const term = document.createElement("dt");
    const definition = document.createElement("dd");
    term.textContent = label;
    definition.textContent = value;
    entry.append(term, definition);
    return entry;
  });
  explanations.replaceChildren(...entries);
  explanations.hidden = !entries.length;
}

async function requestLookup(context) {
  const request = ++lookupRequest;
  const source = capturedSelection?.source ?? { url: location.href, title: document.title };
  heading.textContent = context.selectedText;
  lookupStatus.hidden = false;
  lookupStatus.textContent = "正在查询…";
  showExplanations([]);
  settingsButton.hidden = true;
  retryButton.hidden = true;
  retryContext = null;
  resetSave();
  preview.scrollTop = 0;
  resultBody.scrollTop = 0;
  positionWidget();

  let result;
  try {
    result = await chrome.runtime.sendMessage({ type: "lookupSentence", context });
  } catch {
    // The extension may have been reloaded while this page was open.
  }
  if (request !== lookupRequest) return;
  showLookupResult(result, context, source);
  positionWidget();
}

function resetSave() {
  saveDraft = null;
  saveButton.hidden = true;
  saveButton.disabled = false;
  saveButton.textContent = "保存生词";
  saveStatus.textContent = "";
}

closeButton.addEventListener("pointerdown", (event) => event.preventDefault());
closeButton.addEventListener("click", clearSelection);

saveButton.addEventListener("pointerdown", (event) => event.preventDefault());
saveButton.addEventListener("click", async (event) => {
  if (!event.isTrusted || !saveDraft || saveButton.disabled || saveButton.hidden) return;
  const draft = saveDraft;
  saveButton.disabled = true;
  saveButton.textContent = "正在保存…";
  saveStatus.textContent = "";

  let result;
  try {
    result = await chrome.runtime.sendMessage({ type: "saveWord", ...draft });
  } catch {
    // The extension may have been reloaded while this page was open.
  }
  if (saveDraft !== draft) return;

  if (result?.status === "saved" || result?.status === "already_saved") {
    saveButton.hidden = true;
    saveStatus.textContent = result.status === "saved" ? "已保存到生词本。" : "这条记录已在生词本中。";
  } else {
    saveButton.disabled = false;
    saveButton.textContent = "保存生词";
    saveStatus.textContent = "保存失败，请重试。";
  }
  positionWidget();
});

settingsButton.addEventListener("pointerdown", (event) => event.preventDefault());
settingsButton.addEventListener("click", async (event) => {
  if (!event.isTrusted) return;
  try {
    const result = await chrome.runtime.sendMessage({ type: "openLookupSettings" });
    if (result?.status === "success") return;
  } catch {
    // An older content script can no longer reach the extension after a reload.
  }
  lookupStatus.textContent = "请点击工具栏扩展图标，再打开「查询设置」。";
});

// Keep the original selection while interacting with the popup.
retryButton.addEventListener("pointerdown", (event) => event.preventDefault());
retryButton.addEventListener("click", (event) => {
  if (event.isTrusted && retryContext) void requestLookup(retryContext);
});

queryButton.addEventListener("pointerdown", (event) => event.preventDefault());
queryButton.addEventListener("click", (event) => {
  if (!event.isTrusted) return;

  const context = capturedSelection?.context ?? (selectedRange && captureSelectionContext(selectedRange));
  const moveFocus = shadow.activeElement === queryButton;
  setPreviewOpen(true);
  if (context) {
    void requestLookup(context);
  } else {
    heading.textContent = "查询";
    showLookupResult({ status: "invalid_selection" });
    positionWidget();
  }
  if (moveFocus) preview.focus({ preventScroll: true });
});
