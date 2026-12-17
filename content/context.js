const paragraphSelector = "p, li, blockquote, pre, h1, h2, h3, h4, h5, h6, dt, dd";
const secondaryRegionSelector = "nav, aside, footer, form, [role='navigation'], [role='complementary'], [role='contentinfo']";
const blockSelector = `${paragraphSelector}, td, th, div, article, main, section, body, ${secondaryRegionSelector}`;
const neighboringBlockSelector = "p, li, blockquote, dd";
const shortBlockLength = 120;
const contextRadius = 1200;
const expandedContextRadius = 2000;

function findTextBlock(node) {
  const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
  return element?.closest(blockSelector) ?? document.body;
}

function wrapsOneBlock(element) {
  if (!element?.matches("div:not([role]):not([aria-label]):not([aria-labelledby])") ||
      element.childElementCount !== 1) return false;

  return Array.from(element.childNodes).every((node) =>
    node.nodeType !== Node.TEXT_NODE || !node.data.trim()
  );
}

function findNeighboringBlock(block, direction) {
  let sibling = block[direction];
  for (let parent = block.parentElement; !sibling && wrapsOneBlock(parent); parent = parent.parentElement) {
    sibling = parent[direction];
  }

  while (wrapsOneBlock(sibling)) {
    sibling = sibling.firstElementChild;
  }

  return sibling?.localName === block.localName ? sibling : null;
}

function extendToNeighbors(block, direction, count) {
  if (!block.matches(neighboringBlockSelector)) return block;
  for (let i = 0; i < count; i += 1) {
    const neighbor = findNeighboringBlock(block, direction);
    if (!neighbor) break;
    block = neighbor;
  }
  return block;
}

function getContextRange(selectionRange, expanded) {
  const first = findTextBlock(selectionRange.startContainer);
  const last = findTextBlock(selectionRange.endContainer);
  const shortBlock = first === last && first.textContent.trim().length < shortBlockLength;
  const neighbors = expanded ? 2 : Number(shortBlock);
  const start = extendToNeighbors(first, "previousElementSibling", neighbors);
  const end = extendToNeighbors(last, "nextElementSibling", neighbors);
  const contextRange = document.createRange();
  contextRange.setStart(start, 0);
  contextRange.setEnd(end, end.childNodes.length);
  return contextRange;
}

function captureSelectionContext(selectionRange, { expanded = false } = {}) {
  const contextRange = getContextRange(selectionRange, expanded);
  const walker = document.createTreeWalker(
    contextRange.commonAncestorContainer,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    (node) => {
      if (!contextRange.intersectsNode(node)) return NodeFilter.FILTER_REJECT;
      if (node.nodeType === Node.TEXT_NODE) {
        return getComputedStyle(node.parentElement).visibility === "visible"
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_REJECT;
      }
      if (node.matches("script, style, template, noscript") ||
          (node.matches(secondaryRegionSelector) && !selectionRange.intersectsNode(node))) {
        return NodeFilter.FILTER_REJECT;
      }
      const { display, visibility, contentVisibility } = getComputedStyle(node);
      if (display === "none" || contentVisibility === "hidden") return NodeFilter.FILTER_REJECT;
      if (node.localName === "br" && visibility === "visible") return NodeFilter.FILTER_ACCEPT;
      return NodeFilter.FILTER_SKIP;
    },
  );

  let text = "";
  let start = null;
  let end = null;
  let previousBlock = null;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.localName === "br") {
      text += "\n";
      continue;
    }

    const block = findTextBlock(node);
    if (block !== previousBlock && !node.data.trim()) continue;
    if (previousBlock && block !== previousBlock && !text.endsWith("\n")) text += "\n";
    previousBlock = block;

    // Map the DOM range into the returned text, including the inserted block breaks.
    if (selectionRange.intersectsNode(node)) {
      const from = node === selectionRange.startContainer ? selectionRange.startOffset : 0;
      const to = node === selectionRange.endContainer ? selectionRange.endOffset : node.length;
      if (from < to) {
        start ??= text.length + from;
        end = text.length + to;
      }
    }
    text += node.data;
  }

  if (start === null) return null;

  return selectionContext(text, start, end, expanded);
}

function selectionContext(text, start, end, expanded = false) {
  const rawSelection = text.slice(start, end);
  const selectedText = rawSelection.trim();
  if (!selectedText) return null;

  const selectedStart = start + rawSelection.length - rawSelection.trimStart().length;
  const selectedEnd = selectedStart + selectedText.length;
  const radius = expanded
    ? Math.max(contextRadius, expandedContextRadius - Math.ceil(selectedText.length / 2))
    : contextRadius;
  const before = text.slice(Math.max(0, selectedStart - radius), selectedStart).trimStart();
  const after = text.slice(selectedEnd, selectedEnd + radius).trimEnd();

  return {
    selectedText,
    contextText: before + selectedText + after,
    selectionStart: before.length,
    selectionEnd: before.length + selectedText.length,
  };
}
