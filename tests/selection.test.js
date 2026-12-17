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
  requests.at(-1).resolve(saved);
  await Promise.resolve();
  check("已收藏结果可重新查询", saveButton.hidden && saveStatus.textContent === "已收藏" &&
    !retryButton.hidden && retryButton.textContent === "重新查询");
  const refresh = requestLookup(retryContext, true);
  requests.at(-1).resolve({ status: "network_error" });
  await refresh;
  check("重新查询失败保留旧释义", requests.at(-1).refresh && !explanations.hidden &&
    explanations.textContent.includes("灯") && !retryButton.hidden && !lookupStatus.hidden);
  const again = requestLookup(retryContext, true);
  requests.at(-1).resolve({ ...saved, refreshed: true });
  await again;
  check("新释义需手动确认更新", saveDraft.updateId === saved.savedId && !saveButton.hidden &&
    saveButton.textContent === "更新释义" && requests.at(-1).type === "lookupSentence");
  closeButton.click();
  window.getSelection().removeAllRanges();
  report.dataset.failures = failures;
}

run();
