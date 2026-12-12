import { renderOriginal } from "../pages/original.js";

const report = document.querySelector("#report");
const sentence = "Light the light, then check the light.";
const cases = [
  { sentence, selection: "light" },
  { sentence: "Take a\ncloser look.", selection: "a\ncloser" },
  { sentence: "🌳 See <pine> & fir.", selection: "<pine>" },
  { sentence: "ngmi", selection: "ngmi", hidden: true },
  { sentence: "NGMI", selection: "NGMI", headword: "ngmi", hidden: true },
  { sentence: "WENT", selection: "WENT", headword: "go" },
  { sentence: "ngmi today", selection: "ngmi" },
];
let failures = 0;
const quote = document.createElement("blockquote");
for (const { sentence, selection, headword, hidden = false } of cases) {
  const context = `🌱 ${sentence} ${sentence}`;
  const start = context.lastIndexOf(selection);
  renderOriginal(quote, sentence, context, start, start + selection.length, headword);
  const mark = quote.querySelector("mark");
  const passed = hidden
    ? quote.hidden && !quote.textContent
    : !quote.hidden && quote.textContent === sentence && mark?.textContent === selection &&
      (mark.previousSibling?.textContent ?? "") === sentence.slice(0, sentence.lastIndexOf(selection));
  if (!passed) failures++;
  report.append(`${passed ? "PASS" : "FAIL"} ${sentence}\n`);
}
report.dataset.failures = failures;
