const widget = document.createElement("div");
widget.lang = "zh-CN";
widget.hidden = true;

// Keep saved text and source URLs from other sites out of the page's DOM APIs.
const shadow = widget.attachShadow({ mode: "closed" });
shadow.innerHTML = `
  <style>
    :host {
      all: initial;
      position: fixed;
      inset: 0 auto auto 0;
      width: 0;
      height: 0;
      z-index: 2147483647;
      color: #103d33;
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
      background: #0a5949;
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

    #query, #preview { position: fixed; }
    #query {
      --query-bg: #083f35;
      z-index: 1;
      white-space: nowrap;
      padding: 7px 12px;
      border-radius: 18px;
      background: var(--query-bg);
      box-shadow: 0 2px 10px #103f3833;
    }
    #query:hover { --query-bg: #0a5949; }
    #query svg { width: 19px; height: 19px; stroke: none; }
    #query .wings { fill: var(--query-bg); }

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
      cursor: grab;
      touch-action: none;
      user-select: none;
    }

    header:active { cursor: grabbing; }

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
    #result { min-height: 48px; overflow: auto; user-select: text; }
    #lookup-status, dl, dd, p { margin: 0; }
    #lookup-status { color: #536961; }
    #lookup-status:not([hidden]) + dl { margin-top: 10px; }
    #result:has(.previous-result) #lookup-status {
      padding: 7px 10px;
      border-left: 3px solid #c68321;
      border-radius: 4px;
      background: #fff5e0;
      color: #73430b;
    }
    .previous-result {
      display: inline-block;
      margin-left: 8px;
      padding: 1px 6px;
      border-radius: 4px;
      background: #edf3ef;
      color: #405b52;
      font: 500 12px/1.5 system-ui, sans-serif;
    }
    dl > div + div { margin-top: 10px; }
    dt { color: #536961; font-size: 13px; }
    dd { margin-top: 1px; white-space: pre-wrap; font-size: 15px; }

    #history { margin-top: 12px; border-top: 1px solid #e1eae6; }
    summary {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 10px 0 2px;
      color: #176555;
      cursor: pointer;
      font: 600 13px/1.5 system-ui, sans-serif;
      user-select: none;
    }
    summary:focus-visible { outline-offset: -2px; }
    summary svg { width: 15px; height: 15px; }
    summary span { font-weight: 400; color: #536961; }
    summary svg:last-child { margin-left: auto; }
    details[open] summary svg:last-child { transform: rotate(180deg); }
    ol { list-style: none; margin: 0; padding: 0; }
    li { margin-top: 8px; padding: 10px 12px; background: #f3f8f5; border-radius: 9px; }
    mark {
      background: linear-gradient(179.5deg, transparent 49%, #ffda70 50% 92%, transparent 93%);
      color: #103d33;
      font-weight: 600;
      -webkit-box-decoration-break: clone;
    }
    li p + p { color: #405b52; margin-top: 4px; font-size: 13px; }
    li a {
      display: block;
      margin-top: 5px;
      font-size: 12px;
      color: #176555;
      text-decoration: none;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    li a:hover { text-decoration: underline; }

    footer { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
    footer:has(button:not([hidden]), #save-status:not(:empty)) { margin-top: 14px; }
    #save-status { color: #176555; font-size: 13px; }
    #retry-lookup { margin-left: auto; }
    #retry-lookup.refresh { background: transparent; color: #176555; padding-inline: 8px; }
    #retry-lookup.refresh:hover { background: #e6f1eb; }
  </style>
  <button type="button" id="query" aria-controls="preview" aria-expanded="false">
    <!-- Inline the small mark so the page never needs access to extension assets. -->
    <svg aria-hidden="true" viewBox="0 0 48 48">
      <path fill="#fffeed" d="M2 43C8 37 11 32 11 27C5 26 1 22 1 16C1 9.8 5.7 5 12 5C18.6 5 23 10.2 23 17.6C23 28 16 39 2 43Z"/>
      <path fill="#ffc54d" transform="translate(24 0)" d="M2 43C8 37 11 32 11 27C5 26 1 22 1 16C1 9.8 5.7 5 12 5C18.6 5 23 10.2 23 17.6C23 28 16 39 2 43Z"/>
      <path class="wings" d="M3 13Q15 10 23.5 16.4Q31 8 44 10Q31 15 23.5 25Q16 16 3 13Z"/>
    </svg>查询
  </button>
  <section id="preview" aria-label="查询结果" tabindex="-1" hidden>
    <header title="按住拖动卡片">
      <h2 dir="auto"></h2>
      <button type="button" id="close" aria-label="关闭查询结果" title="关闭 (Esc)">
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 5l14 14M5 19 19 5"/></svg>
      </button>
    </header>
    <div id="result" aria-live="polite">
      <p id="lookup-status"></p>
      <dl id="explanations" aria-label="解释字段" hidden></dl>
      <details id="history" hidden>
        <summary>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 3h12v18l-6-4-6 4z"/></svg>
          其他语境 <span></span>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>
        </summary>
        <ol></ol>
      </details>
    </div>
    <footer>
      <button type="button" id="open-lookup-settings" hidden>查询设置</button>
      <button type="button" id="save-word" hidden>保存生词</button>
      <p id="save-status" role="status"></p>
      <button type="button" id="retry-lookup" hidden>重新识别</button>
    </footer>
  </section>
`;
document.documentElement.append(widget);

const queryButton = shadow.querySelector("#query");
const header = shadow.querySelector("header");
const closeButton = shadow.querySelector("#close");
const heading = shadow.querySelector("h2");
const resultBody = shadow.querySelector("#result");
const preview = shadow.querySelector("#preview");
const lookupStatus = shadow.querySelector("#lookup-status");
const explanations = shadow.querySelector("#explanations");
const previousResult = document.createElement("span");
previousResult.className = "previous-result";
previousResult.textContent = "上次查询结果";
const historyPanel = shadow.querySelector("#history");
const historyList = historyPanel.querySelector("ol");
const settingsButton = shadow.querySelector("#open-lookup-settings");
const retryButton = shadow.querySelector("#retry-lookup");
const saveButton = shadow.querySelector("#save-word");
const saveStatus = shadow.querySelector("#save-status");
const gap = 8;

let selectedRange = null;
let capturedSelection = null;
let selecting = false;
let updateFrame = 0;
// Only the pending query button follows a live selection.
let lookup = null;
let drag = null;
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
  "timeout",
  "network_error",
  "invalid_output",
  "truncated_output",
  "wrong_occurrence",
  "sentence_not_in_context",
  "uncertain",
  "empty_explanations",
]);

const deepSeekErrors = {
  401: "DeepSeek 未接受当前密钥，请检查设置。",
  402: "DeepSeek 账户余额不足，请检查账户。",
  429: "DeepSeek 请求过于频繁，请稍后重试。",
};

// Dynamic text may disappear before the user clicks Query.
function showCapturedSelection(
  range,
  { context, source, container, onDismiss },
) {
  clearSelection();
  selecting = false;
  selectedRange = range;
  capturedSelection = {
    context,
    source,
    container,
    onDismiss,
    rect: range.getBoundingClientRect(),
  };
  positionWidget();
}

function clearSelection(event) {
  cancelAnimationFrame(updateFrame);
  updateFrame = 0;
  const dismissed = capturedSelection;
  capturedSelection = null;
  selectedRange = null;
  queryButton.hidden = true;
  widget.hidden = !lookup;
  dismissed?.onDismiss(event);
}

function closeLookup(event) {
  clearSelection(event);
  const closed = lookup;
  lookup = null;
  lookupRequest++;
  retryContext = null;
  resetSave();
  showHistory(null);
  stopDrag();
  preview.hidden = true;
  widget.hidden = true;
  queryButton.setAttribute("aria-expanded", "false");
  closed?.onDismiss?.(event);
}

function selectionBounds() {
  let rect = selectedRange.getBoundingClientRect();
  if (capturedSelection) {
    if (rect.width) capturedSelection.rect = rect;
    else rect = capturedSelection.rect;
  }
  const container = capturedSelection?.container;
  const bounds = container?.isConnected
    ? container.getBoundingClientRect()
    : rect;
  return {
    rect,
    top: bounds.top,
    bottom: bounds.bottom,
    preferAbove: !!container,
  };
}

function place(element, left, top) {
  const { clientWidth, clientHeight } = document.documentElement;
  const maxLeft = clientWidth - element.offsetWidth - gap;
  const maxTop = clientHeight - element.offsetHeight - gap;
  left = Math.max(gap, Math.min(left, maxLeft));
  top = Math.max(gap, Math.min(top, maxTop));
  element.style.left = `${left}px`;
  element.style.top = `${top}px`;
  return { left, top };
}

// Only use the space beside a paragraph when the button clears its contents,
// including any punctuation left outside the selection.
function placeBesideParagraph(rect) {
  const block = findTextBlock(selectedRange.endContainer);
  if (!block?.matches(paragraphSelector) || selectedRange.getClientRects().length !== 1)
    return false;

  const bounds = block.getBoundingClientRect();
  const limit = Math.min(bounds.right, document.documentElement.clientWidth - gap);
  if (rect.right + gap + queryButton.offsetWidth > limit) return false;

  const contents = document.createRange();
  contents.selectNodeContents(block);
  const end = contents.getBoundingClientRect().right;
  if (end - rect.right > 2 * gap || end + gap + queryButton.offsetWidth > limit)
    return false;
  contents.setStart(selectedRange.endContainer, selectedRange.endOffset);
  if (!/^[\s\p{P}]*$/u.test(contents.toString())) return false;

  place(queryButton, end + gap, (rect.top + rect.bottom - queryButton.offsetHeight) / 2);
  return true;
}

function positionWidget() {
  if (!selectedRange) return;
  const { rect, top, bottom, preferAbove } = selectionBounds();
  const { clientWidth: width, clientHeight: height } = document.documentElement;
  const outside =
    rect.bottom <= 0 ||
    rect.top >= height ||
    rect.right <= 0 ||
    rect.left >= width;
  queryButton.hidden = outside || (!rect.width && !rect.height);
  widget.hidden = queryButton.hidden && !lookup;
  if (queryButton.hidden) return;
  if (!capturedSelection && !lookup && placeBesideParagraph(rect)) return;

  const above = top - gap - queryButton.offsetHeight;
  const below = bottom + gap;
  const fitsBelow = below + queryButton.offsetHeight <= height - gap;
  const useAbove = above >= gap && (preferAbove || !fitsBelow);
  const left = rect.right - queryButton.offsetWidth;
  let y = useAbove ? above : below;
  if (lookup && above >= gap && fitsBelow) {
    // Adjacent words often put the next query button on the card's header.
    const card = preview.getBoundingClientRect();
    if (
      left < card.right &&
      rect.right > card.left &&
      y < card.bottom &&
      y + queryButton.offsetHeight > card.top
    ) {
      y = useAbove ? below : above;
    }
  }
  place(queryButton, left, y);
}

function positionPreview() {
  if (!lookup) return;
  if (lookup.position) {
    preview.style.maxHeight = "";
    lookup.position = place(preview, lookup.position.left, lookup.position.top);
    return;
  }

  // Use the selection's position at query time, even if the page has scrolled.
  const { rect, top, bottom, preferAbove } = lookup.anchor;
  const roomBelow = document.documentElement.clientHeight - bottom - gap * 2;
  const roomAbove = top - gap * 2;
  preview.style.maxHeight = `min(440px, 70vh, ${Math.max(200, roomAbove, roomBelow)}px)`;
  const above =
    (preferAbove && preview.offsetHeight <= roomAbove) ||
    (preview.offsetHeight > roomBelow && roomAbove > roomBelow);
  place(
    preview,
    rect.left,
    above ? top - gap - preview.offsetHeight : bottom + gap,
  );
}

function stopDrag() {
  if (drag && header.hasPointerCapture(drag.id))
    header.releasePointerCapture(drag.id);
  drag = null;
}

header.addEventListener("pointerdown", (event) => {
  if (
    !event.isPrimary ||
    event.button !== 0 ||
    event.target.closest("button") ||
    !lookup
  )
    return;
  event.preventDefault();
  const rect = preview.getBoundingClientRect();
  header.setPointerCapture(event.pointerId);
  drag = {
    id: event.pointerId,
    dx: event.clientX - rect.left,
    dy: event.clientY - rect.top,
  };
});
header.addEventListener("pointermove", (event) => {
  if (drag?.id !== event.pointerId || !lookup) return;
  lookup.position = {
    left: event.clientX - drag.dx,
    top: event.clientY - drag.dy,
  };
  positionPreview();
});
header.addEventListener("lostpointercapture", stopDrag);

function updateSelection() {
  const selection = window.getSelection();
  if (selecting || selection?.anchorNode?.getRootNode() === shadow) return;

  const text = selection?.toString().trim();
  if (!text || !selection.rangeCount) {
    clearSelection();
    return;
  }

  const range = selection.getRangeAt(0);
  if (
    selectedRange &&
    range.startContainer === selectedRange.startContainer &&
    range.startOffset === selectedRange.startOffset &&
    range.endContainer === selectedRange.endContainer &&
    range.endOffset === selectedRange.endOffset
  )
    return;

  selectedRange = range.cloneRange();
  positionWidget();
}

function scheduleSelectionUpdate() {
  if (capturedSelection || selecting || updateFrame) return;
  updateFrame = requestAnimationFrame(() => {
    updateFrame = 0;
    updateSelection();
  });
}

document.addEventListener(
  "pointerdown",
  (event) => {
    if (
      !event.isPrimary ||
      event.button !== 0 ||
      event.composedPath().includes(widget)
    )
      return;
    selecting = true;
    clearSelection(event);
  },
  true,
);

function finishSelection(event) {
  if (!event.isPrimary || !selecting) return;
  selecting = false;
  scheduleSelectionUpdate();
}

window.addEventListener("pointerup", finishSelection, true);
window.addEventListener("pointercancel", finishSelection, true);
window.addEventListener("blur", () => {
  selecting = false;
  stopDrag();
});
document.addEventListener("selectionchange", scheduleSelectionUpdate);
document.addEventListener(
  "keydown",
  (event) => {
    if (event.key === "Escape" && !widget.hidden) closeLookup(event);
  },
  true,
);
window.addEventListener("scroll", positionWidget, true);
window.addEventListener("pagehide", closeLookup);
window.navigation?.addEventListener("currententrychange", (event) => {
  if (event.from?.url && new URL(event.from.url).pathname !== location.pathname)
    closeLookup();
});
function reposition() {
  positionPreview();
  positionWidget();
}
window.addEventListener("resize", reposition);
document.addEventListener("fullscreenchange", () => {
  stopDrag();
  (document.fullscreenElement ?? document.documentElement).append(widget);
  reposition();
});
// In fullscreen the popover lives inside the player.
for (const type of ["pointerdown", "mousedown", "click", "dblclick"]) {
  widget.addEventListener(type, (event) => event.stopPropagation());
}

function contextForRetry(result, context) {
  if (!context) return null;
  if (result?.status === "insufficient_context") {
    const expanded = lookup.expanded;
    return expanded &&
      expanded.selectedText === context.selectedText &&
      (expanded.contextText !== context.contextText ||
        expanded.selectionStart !== context.selectionStart)
      ? expanded
      : null;
  }
  if (
    retryableStatuses.has(result?.status) ||
    (result?.status === "api_error" &&
      (result.code === 429 || result.code >= 500))
  ) {
    return context;
  }
  return null;
}

function showLookupResult(result, context, source) {
  const success = result?.status === "success";
  const apiError = result?.status === "api_error";
  const needsContext = result?.status === "insufficient_context";
  saveButton.disabled = false;
  if (success || !saveDraft) showHistory(result?.history);
  if (success) {
    resetSave();
    showExplanations(result.explanations);
    const { sentence, lemma, explanations: fields } = result;
    saveDraft = { context, sentence, lemma, explanations: fields, source };
    if (result.savedId && !result.refreshed) {
      saveStatus.textContent = "已收藏";
    } else {
      saveButton.hidden = false;
      if (result.savedId) {
        saveDraft.updateId = result.savedId;
        saveButton.textContent = "更新释义";
      } else if (result.savedElsewhere) {
        saveButton.textContent = "保存此出处";
      }
    }
  }
  lookupStatus.hidden = success;
  if (!success) {
    if (saveDraft) explanations.querySelector("dt")?.append(previousResult);
    lookupStatus.textContent = apiError
      ? (deepSeekErrors[result.code] ??
        `DeepSeek 请求失败（HTTP ${result.code}）。请稍后重试。`)
      : (lookupMessages[result?.status] ?? "无法启动查询，请刷新网页后重试。");
  }
  settingsButton.hidden =
    result?.status !== "missing_key" &&
    result?.status !== "no_explanation_fields" &&
    result?.status !== "settings_error" &&
    !(apiError && result.code === 401);
  const retry = contextForRetry(result, context);
  retryContext = retry ?? saveDraft?.context ?? null;
  retryButton.hidden = !retryContext;
  retryButton.classList.toggle("refresh", !!saveDraft);
  if (needsContext && retry) retryButton.textContent = "扩大上下文重试";
  else if (saveDraft || result?.status === "empty_explanations")
    retryButton.textContent = "重新查询";
  else retryButton.textContent = "重新识别";
  if (needsContext && !retryContext) {
    lookupStatus.textContent += " 选区附近没有更多可用正文，请换一个选区。";
  }
}

function showHistory(history) {
  historyPanel.open = false;
  historyPanel.hidden = !history;
  historyList.replaceChildren();
  const summary = historyPanel.querySelector("span");
  if (!history) {
    summary.textContent = "";
    return;
  }

  const { count, examples } = history;
  summary.textContent = count > examples.length
    ? `· ${count} 条收藏，显示最近 ${examples.length} 条`
    : `· ${count} 条收藏`;
  for (const { before, selected, after, field, source } of examples) {
    const item = document.createElement("li");
    const sentence = document.createElement("p");
    sentence.dir = "auto";
    const mark = document.createElement("mark");
    mark.textContent = selected;
    sentence.append(before, mark, after);
    const meaning = document.createElement("p");
    meaning.textContent = ["含义", "上下文释义"].includes(field.label)
      ? field.value : `${field.label} · ${field.value}`;
    const link = document.createElement("a");
    link.href = source.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.title = source.title;
    link.textContent = `↗ ${source.title}`;
    item.append(sentence, meaning, link);
    historyList.append(item);
  }
}

historyPanel.addEventListener("toggle", positionPreview);

function showExplanations(fields) {
  const entries = fields
    .filter(({ value }) => value?.trim())
    .map(({ label, value }) => {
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

async function requestLookup(context, refresh = false) {
  const request = ++lookupRequest;
  const source = lookup.source;
  heading.textContent = context.selectedText;
  previousResult.remove();
  lookupStatus.hidden = false;
  lookupStatus.textContent = refresh ? "正在重新查询…" : "正在查询…";
  // Keep a usable answer on screen if a manual refresh fails.
  if (refresh && saveDraft) {
    saveButton.disabled = true;
  } else {
    resetSave();
    showExplanations([]);
    showHistory(null);
  }
  settingsButton.hidden = true;
  retryButton.hidden = true;
  retryContext = null;
  preview.scrollTop = 0;
  resultBody.scrollTop = 0;
  positionPreview();

  let result;
  try {
    result = await chrome.runtime.sendMessage({
      type: "lookupSentence",
      context,
      sourceUrl: source.url,
      refresh,
    });
  } catch {
    // The extension may have been reloaded while this page was open.
  }
  if (request !== lookupRequest) return;
  showLookupResult(result, context, source);
  positionPreview();
}

function resetSave() {
  saveDraft = null;
  retryButton.disabled = false;
  saveButton.hidden = true;
  saveButton.disabled = false;
  saveButton.textContent = "保存生词";
  saveStatus.textContent = "";
}

closeButton.addEventListener("pointerdown", (event) => event.preventDefault());
closeButton.addEventListener("click", closeLookup);

saveButton.addEventListener("pointerdown", (event) => event.preventDefault());
saveButton.addEventListener("click", async (event) => {
  if (
    !event.isTrusted ||
    !saveDraft ||
    saveButton.disabled ||
    saveButton.hidden
  )
    return;
  const draft = saveDraft;
  const action = saveButton.textContent;
  retryButton.disabled = true;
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

  retryButton.disabled = false;
  if (["saved", "already_saved", "updated"].includes(result?.status)) {
    saveButton.hidden = true;
    saveStatus.textContent = result.status === "updated" ? "已更新释义" : "已收藏";
  } else if (result?.status === "stale_save") {
    saveButton.hidden = true;
    saveStatus.textContent = "收藏已变更，请重新查询。";
  } else {
    saveButton.disabled = false;
    saveButton.textContent = action;
    saveStatus.textContent = "保存失败，请重试。";
  }
  positionPreview();
});

settingsButton.addEventListener("pointerdown", (event) =>
  event.preventDefault(),
);
settingsButton.addEventListener("click", async (event) => {
  if (!event.isTrusted) return;
  try {
    const result = await chrome.runtime.sendMessage({
      type: "openLookupSettings",
    });
    if (result?.status === "success") return;
  } catch {
    // An older content script can no longer reach the extension after a reload.
  }
  lookupStatus.textContent = "请点击工具栏扩展图标，再打开「查询设置」。";
});

// Keep the original selection while interacting with the popup.
retryButton.addEventListener("pointerdown", (event) => event.preventDefault());
retryButton.addEventListener("click", (event) => {
  if (event.isTrusted && retryContext) void requestLookup(retryContext, true);
});

queryButton.addEventListener("pointerdown", (event) => event.preventDefault());
queryButton.addEventListener("click", (event) => {
  if (event.isTrusted && selectedRange) openLookup();
});

function openLookup() {
  const context =
    capturedSelection?.context ?? captureSelectionContext(selectedRange);
  const moveFocus = shadow.activeElement === queryButton;
  const previous = lookup;
  lookup = {
    anchor: selectionBounds(),
    position: previous?.position,
    source: capturedSelection?.source ?? {
      url: location.href,
      title: document.title,
    },
    expanded:
      !capturedSelection && context
        ? captureSelectionContext(selectedRange, { expanded: true })
        : null,
    onDismiss: capturedSelection?.onDismiss,
  };
  // Transfer the caption pause to the card before discarding the query button.
  capturedSelection = null;
  clearSelection();
  previous?.onDismiss?.();
  preview.hidden = false;
  queryButton.setAttribute("aria-expanded", "true");
  if (context) {
    void requestLookup(context);
  } else {
    lookupRequest++;
    resetSave();
    showExplanations([]);
    heading.textContent = "查询";
    showLookupResult({ status: "invalid_selection" });
    positionPreview();
  }
  if (moveFocus) preview.focus({ preventScroll: true });
}
