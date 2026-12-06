const cases = [
  {
    name: "重复词用选区定位",
    html: "<p>The bag is light. Turn on the <em data-start>light</em>.</p>",
    before: "The bag is light. Turn on the ",
    selected: "light",
    after: ".",
  },
  {
    name: "合并跨段选区并保留段落边界",
    html: "<p>Read <em data-start>this</em>.</p><p><strong data-end>Then</strong> continue.</p>",
    before: "Read ",
    selected: "this.\nThen",
    after: " continue.",
  },
  {
    name: "短段落带上相邻同类正文",
    html: "<p>A small box sat on the desk.</p><p>She <em data-start>opened</em> it.</p><p>A note fell out.</p>",
    before: "A small box sat on the desk.\nShe ",
    selected: "opened",
    after: " it.\nA note fell out.",
  },
  {
    name: "行内标签不会打断选中的词组",
    html: "<p>A <span data-start><em>blue</em> <strong>box</strong></span> fell.</p>",
    before: "A ",
    selected: "blue box",
    after: " fell.",
  },
  {
    name: "同一篇正文中的排版包装不截断邻段",
    html: "<article><div><p>The seed had just sprouted.</p></div><div><p>Its <em data-start>radicle</em> was tiny.</p></div><div><p>It grew down into the soil.</p></div></article>",
    before: "The seed had just sprouted.\nIts ",
    selected: "radicle",
    after: " was tiny.\nIt grew down into the soil.",
  },
  {
    name: "邻近代码和下一节标题不会混入短正文",
    html: "<article><pre>build --dry-run</pre><p>The casing is <em data-start>brittle</em>.</p><h2>Next chapter</h2><p>Unrelated text.</p></article>",
    before: "The casing is ",
    selected: "brittle",
    after: ".",
  },
  {
    name: "隐藏文字和隐藏换行不会污染原文",
    html: '<p>Turn <span style="visibility:hidden">debug</span>on<br hidden> the <em data-start>light</em>.</p>',
    before: "Turn on the ",
    selected: "light",
    after: ".",
  },
  {
    name: "正文容器中的导航和侧栏被排除",
    html: "<div><nav>Home</nav>Read this <em data-start>word</em> here.<aside>Related links</aside></div>",
    before: "Read this ",
    selected: "word",
    after: " here.",
  },
  {
    name: "读者明确选中侧栏时仍可获取侧栏原文",
    html: "<article><p>Main text.</p><aside>Definition of <em data-start>margin</em>.</aside></article>",
    before: "Definition of ",
    selected: "margin",
    after: ".",
  },
  {
    name: "排版包装的查找停在具名区域",
    html: '<article><div><p>A book lay open.</p></div><div><p>She <em data-start>read</em> aloud.</p></div><div role="complementary"><p>Other books.</p></div></article>',
    before: "A book lay open.\nShe ",
    selected: "read",
    after: " aloud.",
  },
  {
    name: "长上下文受窗口限制且偏移仍指向选区",
    html: `<p>${"x ".repeat(800)}<em data-start>word</em>${" y".repeat(800)}</p>`,
    before: "x ".repeat(600),
    selected: "word",
    after: " y".repeat(600),
  },
  {
    name: "扩大上下文时每侧最多补两个同类段落",
    html: "<article><p>Farther.</p><p>Two back.</p><p>One back.</p><p>Pick <em data-start>this</em>.</p><p>One ahead.</p><p>Two ahead.</p><h2>Next chapter</h2><p>Unrelated.</p></article>",
    expanded: true,
    before: "Two back.\nOne back.\nPick ",
    selected: "this",
    after: ".\nOne ahead.\nTwo ahead.",
  },
  {
    name: "扩大上下文可以补回同一段落内被裁掉的原文",
    html: `<p>${"x ".repeat(950)}<em data-start>word</em>${" y".repeat(950)}</p>`,
    expanded: true,
    before: "x ".repeat(950),
    selected: "word",
    after: " y".repeat(950),
  },
];

const fixture = document.querySelector("#fixture");
const report = document.querySelector("#report");
let failures = 0;

for (const { name, html, before, selected, after, expanded } of cases) {
  fixture.innerHTML = html;
  const start = fixture.querySelector("[data-start]");
  const end = fixture.querySelector("[data-end]") ?? start;
  const selection = document.createRange();
  selection.setStart(start, 0);
  selection.setEnd(end, end.childNodes.length);
  const result = captureSelectionContext(selection, { expanded });

  const passed = result?.contextText === before + selected + after &&
    result.selectedText === selected &&
    result.selectionStart === before.length &&
    result.selectionEnd === before.length + selected.length;
  if (!passed) failures += 1;
  report.append(`${passed ? "PASS" : "FAIL"} ${name}\n`);
  if (!passed) report.append(`     ${JSON.stringify(result)}\n`);
}

fixture.replaceChildren();
report.dataset.failures = failures;
