const report = document.querySelector("#report");
const requests = [];
let failures = 0;
function check(name, passed) {
  if (!passed) failures++;
  report.append(`${passed ? "PASS" : "FAIL"} ${name}\n`);
}

window.chrome ??= {};
window.chrome.runtime = {
  sendMessage(message) {
    return new Promise((resolve) => requests.push({ ...message, resolve }));
  },
};

function selectWord(index) {
  const range = document.createRange();
  range.selectNodeContents(document.querySelectorAll("em")[index]);
  window.getSelection().removeAllRanges();
  window.getSelection().addRange(range);
  updateSelection();
}

async function run() {
  const paragraph = document.querySelector("em").parentElement;
  paragraph.style.width = "360px";
  selectWord(0);
  const word = selectedRange.getBoundingClientRect();
  const beside = queryButton.getBoundingClientRect();
  if (word.right + beside.width + 32 <= document.documentElement.clientWidth) {
    check("段末有空白时查询按钮避开句号和下一行",
      beside.left > word.right && beside.top < word.bottom && beside.bottom > word.top);
  }
  paragraph.style.width = "fit-content";
  positionWidget();
  check("段末空间不足时查询按钮回到选区下方", queryButton.getBoundingClientRect().top >= word.bottom);
  paragraph.style.width = "";
  const middle = document.createRange();
  middle.setStart(paragraph.firstChild, 0);
  middle.setEnd(paragraph.firstChild, 4);
  window.getSelection().removeAllRanges();
  window.getSelection().addRange(middle);
  updateSelection();
  check("段中选词不遮住后文", queryButton.getBoundingClientRect().top >= middle.getBoundingClientRect().bottom);
  selectWord(0);
  openLookup();
  const initial = preview.getBoundingClientRect();
  window.getSelection().removeAllRanges();
  document.body.dispatchEvent(new PointerEvent("pointerdown", { isPrimary: true, bubbles: true }));
  document.body.dispatchEvent(new PointerEvent("pointerup", { isPrimary: true, bubbles: true }));
  window.scrollTo(0, innerHeight);
  await new Promise(requestAnimationFrame);
  const moved = preview.getBoundingClientRect();
  check("等待查询期间点击网页、取消选区和滚动都不会关闭或移动卡片",
    moved.width > 0 && initial.x === moved.x && initial.y === moved.y && heading.textContent === "light");
  window.scrollTo(0, 0);
  selectWord(1);
  check("新选区只显示查询入口，旧查询继续等待",
    !preview.hidden && !queryButton.hidden && heading.textContent === "light" && requests.length === 1);

  requests[0].resolve({ status: "insufficient_context" });
  await Promise.resolve();
  check("扩大上下文仍针对原词", retryContext?.selectedText === "light" &&
    retryContext.contextText.includes("Two paragraphs back."));
  openLookup();
  check("再次点击查询后替换卡片", heading.textContent === "window" && queryButton.hidden);
  selectWord(2);
  openLookup();
  requests[2].resolve({ status: "success", sentence: "Close the door.", explanations: [{ label: "释义", value: "门" }] });
  await Promise.resolve();
  requests[1].resolve({ status: "network_error" });
  await Promise.resolve();
  check("迟到的旧响应不会覆盖新结果", heading.textContent === "door" && !saveButton.hidden &&
    explanations.textContent.includes("门"));

  selectWord(0);
  check("重新选词不改变可保存的原句", saveDraft?.sentence === "Close the door.");
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  check("Esc 关闭卡片和查询入口", widget.hidden && preview.hidden && queryButton.hidden);
  selectWord(1);
  openLookup();
  closeButton.click();
  requests[3].resolve({ status: "timeout" });
  await Promise.resolve();
  check("关闭后请求完成不会重新打开卡片", widget.hidden && preview.hidden);
  selectWord(0);
  openLookup();
  const saved = { status: "success", sentence: "Turn on the light.", savedId: "id",
    explanations: [{ label: "含义", value: "灯" }] };
  const history = { count: 1, examples: [{
    before: "The bag is ", selected: "light", after: ".", field: { label: "含义", value: "轻的" },
    source: { title: "Example <b>page</b>", url: "https://example.org/article" },
  }] };
  requests.at(-1).resolve({ ...saved, history });
  await Promise.resolve();
  check("已收藏结果可重新查询", saveButton.hidden && saveStatus.textContent === "已收藏" &&
    !retryButton.hidden && retryButton.textContent === "重新查询");
  check("历史默认收起，不混入当前释义和保存内容", !historyPanel.hidden && !historyPanel.open &&
    !explanations.textContent.includes("轻的") && !saveDraft.history && !widget.shadowRoot);
  historyPanel.querySelector("summary").click();
  const link = historyPanel.querySelector("a");
  check("展开可查看高亮原句、当时的释义和出处", historyPanel.open &&
    historyPanel.querySelector("mark").textContent === "light" && historyList.textContent.includes("轻的") &&
    link.href === history.examples[0].source.url && !link.querySelector("b") && link.rel.includes("noreferrer"));
  const refresh = requestLookup(retryContext, true);
  requests.at(-1).resolve({ status: "network_error" });
  await refresh;
  check("重新查询失败保留旧释义", requests.at(-1).refresh && !explanations.hidden &&
    explanations.textContent.includes("灯") && !retryButton.hidden && !lookupStatus.hidden);
  check("重查失败时标明旧释义，不改变可保存的内容",
    explanations.textContent.includes("上次查询结果") && saveDraft.explanations[0].label === "含义");
  check("重新查询失败保留已展开的历史", historyPanel.open && historyList.contains(link));
  const again = requestLookup(retryContext, true);
  check("再次重查时移除旧结果警示", !explanations.textContent.includes("上次查询结果"));
  requests.at(-1).resolve({ ...saved, refreshed: true });
  await again;
  check("新释义需手动确认更新", saveDraft.updateId === saved.savedId && !saveButton.hidden &&
    saveButton.textContent === "更新释义" && requests.at(-1).type === "lookupSentence");
  check("新结果不再标为旧释义", lookupStatus.hidden && !explanations.textContent.includes("上次查询结果"));
  check("没有相关收藏时隐藏提示并清除旧内容", historyPanel.hidden && !historyList.children.length);
  selectWord(0);
  openLookup();
  requests.at(-1).resolve({ status: "network_error", history });
  await Promise.resolve();
  check("离线时仍可查看历史，不能把它保存为当前释义", !historyPanel.hidden &&
    !lookupStatus.hidden && explanations.hidden && saveButton.hidden && !saveDraft);
  check("首次查询失败不显示旧释义标记", !explanations.textContent.includes("上次查询结果"));
  selectWord(2);
  openLookup();
  check("换词立即清除旧历史", historyPanel.hidden && !historyList.children.length);
  closeButton.click();
  requests.at(-1).resolve({ ...saved, history });
  await Promise.resolve();
  check("关闭后迟到的响应不再显示历史", historyPanel.hidden && !historyList.children.length);
  window.getSelection().removeAllRanges();
  report.dataset.failures = failures;
}

run();
