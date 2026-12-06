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
      color: #1f3329;
      font: 14px/1.5 system-ui, sans-serif;
    }

    :host([hidden]) { display: none; }

    button {
      padding: 5px 12px;
      border: 0;
      border-radius: 5px;
      background: #284936;
      color: #fff;
      cursor: pointer;
      font: 600 13px/1.5 system-ui, sans-serif;
    }

    button:focus-visible {
      outline: 2px solid #284936;
      outline-offset: 3px;
    }

    section {
      box-sizing: border-box;
      width: min(320px, calc(100vw - 16px));
      max-height: min(340px, 65vh);
      overflow: auto;
      margin-block-start: 6px;
      padding: 10px 12px;
      border: 1px solid #a6baa9;
      border-radius: 6px;
      background: #f0f4ed;
      box-shadow: 0 3px 12px #1f33292b;
    }

    blockquote {
      margin: 4px 0 0;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }

    #lookup {
      margin-bottom: 10px;
      padding-bottom: 10px;
      border-bottom: 1px solid #a6baa9;
    }

    #original-word {
      margin: 0 0 8px;
      overflow-wrap: anywhere;
    }

    #lookup-status,
    #original-sentence {
      margin: 4px 0 0;
      overflow-wrap: anywhere;
    }

    #original-sentence {
      max-height: min(110px, 24vh);
      overflow: auto;
      white-space: pre-wrap;
    }

    #context-text {
      max-height: min(140px, 30vh);
      overflow: auto;
    }

    #explanations {
      margin: 8px 0 0;
      overflow-wrap: anywhere;
    }

    #explanations > div + div {
      margin-top: 6px;
    }

    #explanations dt {
      font-weight: 700;
    }

    #explanations dd {
      margin: 0;
      white-space: pre-wrap;
    }

    #open-lookup-settings,
    #retry-lookup {
      margin-top: 6px;
      padding: 0;
      background: transparent;
      color: #284936;
      text-decoration: underline;
    }

    mark {
      background: #d4e9a9;
      color: inherit;
    }
  </style>
  <button type="button" aria-controls="preview" aria-expanded="false">查询</button>
  <section id="preview" aria-label="上下文" hidden>
    <div id="lookup">
      <p id="original-word" hidden><strong>原词</strong> <span></span></p>
      <strong>原文</strong>
      <div aria-live="polite">
        <p id="lookup-status"></p>
        <p id="original-sentence" hidden></p>
        <dl id="explanations" aria-label="解释字段" hidden></dl>
      </div>
      <button type="button" id="open-lookup-settings" hidden>DeepSeek 设置</button>
      <button type="button" id="retry-lookup" hidden>重新识别</button>
    </div>
    <div id="context-content">
      <strong>上下文</strong>
      <blockquote id="context-text" tabindex="0"></blockquote>
    </div>
  </section>
`;
document.documentElement.append(widget);

const queryButton = shadow.querySelector("button");
const preview = shadow.querySelector("#preview");
const lookupStatus = shadow.querySelector("#lookup-status");
const originalWord = shadow.querySelector("#original-word");
const originalWordText = originalWord.querySelector("span");
const originalSentence = shadow.querySelector("#original-sentence");
const explanations = shadow.querySelector("#explanations");
const settingsButton = shadow.querySelector("#open-lookup-settings");
const retryButton = shadow.querySelector("#retry-lookup");
const contextContent = shadow.querySelector("#context-content");
const contextPreview = shadow.querySelector("#context-text");
const gap = 8;

let selectedRange = null;
let selecting = false;
let updateFrame = 0;
let lookupRequest = 0;
let retryContext = null;

const lookupMessages = {
  invalid_selection: "请重新划选网页正文。",
  selection_too_long: "选区太长，请缩小选区再试。",
  missing_key: "请先设置 DeepSeek API Key。",
  settings_error: "无法读取密钥。请打开 DeepSeek 设置后重试。",
  timeout: "DeepSeek 响应超时，请稍后重试。",
  network_error: "无法连接 DeepSeek，请检查网络后重试。",
  invalid_output: "DeepSeek 未返回可读取的原句。",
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
  "wrong_occurrence", "sentence_not_in_context", "uncertain",
]);

const deepSeekErrors = {
  401: "DeepSeek 未接受当前密钥，请检查设置。",
  402: "DeepSeek 账户余额不足，请检查账户。",
  429: "DeepSeek 请求过于频繁，请稍后重试。",
};

function setPreviewOpen(open) {
  if (!open) {
    lookupRequest += 1;
    retryContext = null;
  }
  preview.hidden = !open;
  queryButton.setAttribute("aria-expanded", String(open));
}

function clearSelection() {
  cancelAnimationFrame(updateFrame);
  updateFrame = 0;
  selectedRange = null;
  widget.hidden = true;
  setPreviewOpen(false);
  contextPreview.textContent = "";
}

function positionWidget() {
  if (!selectedRange) return;

  const rect = selectedRange.getBoundingClientRect();
  const { clientWidth: width, clientHeight: height } = document.documentElement;
  const outsideViewport = rect.bottom <= 0 || rect.top >= height ||
    rect.right <= 0 || rect.left >= width;
  widget.hidden = outsideViewport || (!rect.width && !rect.height);
  if (widget.hidden) return;

  const buttonLeft = rect.right - queryButton.offsetWidth;
  const maxLeft = width - widget.offsetWidth - gap;
  const left = Math.max(gap, Math.min(buttonLeft, maxLeft));
  const below = rect.bottom + gap;
  const top = below + widget.offsetHeight <= height
    ? below
    : Math.max(gap, rect.top - widget.offsetHeight - gap);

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

  selectedRange = selection.getRangeAt(0).cloneRange();
  setPreviewOpen(false);
  positionWidget();
}

function scheduleSelectionUpdate() {
  if (selecting || updateFrame) return;
  updateFrame = requestAnimationFrame(() => {
    updateFrame = 0;
    updateSelection();
  });
}

document.addEventListener("pointerdown", (event) => {
  if (!event.isPrimary || event.button !== 0 || event.composedPath().includes(widget)) return;
  selecting = true;
  clearSelection();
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

function contextForRetry(result, context) {
  if (!context) return null;
  if (result?.status === "insufficient_context" && selectedRange) {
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

function showLookupResult(result, context) {
  const success = result?.status === "success";
  const apiError = result?.status === "api_error";
  const needsContext = result?.status === "insufficient_context";
  originalSentence.hidden = !success;
  originalSentence.textContent = success ? result.sentence : "";
  showExplanations(success ? result.explanations ?? [] : []);
  lookupStatus.hidden = success;
  if (!success) {
    lookupStatus.textContent = apiError
      ? deepSeekErrors[result.code] ?? `DeepSeek 请求失败（HTTP ${result.code}）。请稍后重试。`
      : lookupMessages[result?.status] ?? "无法启动查询，请刷新网页后重试。";
  }
  settingsButton.hidden = result?.status !== "missing_key" &&
    result?.status !== "settings_error" && !(apiError && result.code === 401);
  retryContext = contextForRetry(result, context);
  retryButton.hidden = !retryContext;
  retryButton.textContent = needsContext ? "扩大上下文重试" : "重新识别";
  if (needsContext && !retryContext) {
    lookupStatus.textContent += " 选区附近没有更多可用正文，请换一个选区。";
  }
}

function showExplanations(fields) {
  const entries = fields.map(({ label, value }) => {
    const entry = document.createElement("div");
    const term = document.createElement("dt");
    const definition = document.createElement("dd");
    term.textContent = label;
    definition.textContent = value ?? "本次未返回";
    entry.append(term, definition);
    return entry;
  });
  explanations.replaceChildren(...entries);
  explanations.hidden = !entries.length;
}

async function requestOriginalSentence(context) {
  const request = ++lookupRequest;
  lookupStatus.hidden = false;
  lookupStatus.textContent = "正在识别原句…";
  originalSentence.hidden = true;
  originalSentence.textContent = "";
  showExplanations([]);
  settingsButton.hidden = true;
  retryButton.hidden = true;
  retryContext = null;

  let result;
  try {
    result = await chrome.runtime.sendMessage({ type: "lookupSentence", context });
  } catch {
    // The extension may have been reloaded while this page was open.
  }
  if (request !== lookupRequest) return;
  showLookupResult(result, context);
  positionWidget();
}

settingsButton.addEventListener("pointerdown", (event) => event.preventDefault());
settingsButton.addEventListener("click", async (event) => {
  if (!event.isTrusted) return;
  try {
    const result = await chrome.runtime.sendMessage({ type: "openDeepSeekSettings" });
    if (result?.status === "success") return;
  } catch {
    // An older content script can no longer reach the extension after a reload.
  }
  lookupStatus.textContent = "请从工具栏扩展弹窗打开「DeepSeek 设置」。";
});

function displayContextAndQuery(context) {
  contextContent.hidden = false;
  const { contextText, selectionStart, selectionEnd, selectedText } = context;
  originalWord.hidden = false;
  originalWordText.textContent = selectedText;
  const highlight = document.createElement("mark");
  highlight.textContent = selectedText;
  contextPreview.replaceChildren(
    contextText.slice(0, selectionStart),
    highlight,
    contextText.slice(selectionEnd),
  );
  void requestOriginalSentence(context);
  positionWidget();
  preview.scrollTop = 0;
  contextPreview.scrollTop = 0;
  const highlightTop = highlight.getBoundingClientRect().top - contextPreview.getBoundingClientRect().top;
  contextPreview.scrollTop = Math.max(0, highlightTop - contextPreview.clientHeight / 2);
}

// Keep the original selection while interacting with the popup buttons.
retryButton.addEventListener("pointerdown", (event) => event.preventDefault());
retryButton.addEventListener("click", (event) => {
  if (event.isTrusted && retryContext) displayContextAndQuery(retryContext);
});

queryButton.addEventListener("pointerdown", (event) => event.preventDefault());
queryButton.addEventListener("click", (event) => {
  if (!event.isTrusted) return;
  if (!preview.hidden) {
    setPreviewOpen(false);
    positionWidget();
    return;
  }

  const context = selectedRange && captureSelectionContext(selectedRange);
  setPreviewOpen(true);
  if (context) {
    displayContextAndQuery(context);
  } else {
    originalWord.hidden = true;
    contextContent.hidden = true;
    showLookupResult({ status: "invalid_selection" });
    positionWidget();
  }
});
