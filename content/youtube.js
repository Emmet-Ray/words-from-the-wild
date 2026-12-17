// Keep YouTube's own text and layout. A word may span multiple styled segments.
function readCaption(root) {
  const parts = [];
  let text = "";
  let line;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const segment = node.parentElement.closest(".ytp-caption-segment");
    if (!segment) continue;
    const nextLine = segment.closest(".caption-visual-line");
    if (line && line !== nextLine) text += " ";
    line = nextLine;
    parts.push({ node, start: text.length });
    text += node.data;
  }

  function rangeFor(start, end) {
    const first = parts.findLast((part) => part.start <= start);
    const last = parts.findLast((part) => part.start < end);
    const range = document.createRange();
    range.setStart(first.node, start - first.start);
    range.setEnd(last.node, end - last.start);
    return range;
  }

  const words = Array.from(text.matchAll(/[\p{L}\p{N}\p{M}]+(?:[-'’][\p{L}\p{N}\p{M}]+)*/gu), (match) => {
    const start = match.index;
    const end = start + match[0].length;
    return { start, end, range: rangeFor(start, end) };
  });
  return { text, words, rangeFor };
}

function captionWordAt(words, x, y) {
  return words.find(({ range }) => Array.from(range.getClientRects()).some((rect) =>
    x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom
  ));
}

// Rolling captions often repeat the last line or grow one word at a time.
function overlapSize(left, right) {
  for (let size = Math.min(left.length, right.length); size > 0; size--) {
    if (left.slice(-size).every((word, i) => word === right[i])) return size;
  }
  return 0;
}

// Keep a short timeline so a replay can also supply already-seen following lines.
function captionTimeline() {
  const samples = [];
  function record(time, text) {
    const last = samples.at(-1);
    if (last && last.text === text && time >= last.end && time - last.end < 1) {
      last.end = time;
      return;
    }
    samples.push({ start: time, end: time, text });
    if (samples.length > 80) samples.shift();
  }

  function contextAt(time, text, start, end) {
    const before = [];
    const after = [];
    const nearby = samples.filter((cue) => cue.end >= time - 15 && cue.start <= time + 15)
      .sort((a, b) => a.start - b.start);
    for (const cue of nearby) {
      if (cue.start <= time && cue.end >= time) continue;
      const side = cue.end < time ? before : after;
      const words = cue.text.trim().split(/\s+/);
      side.push(...words.slice(overlapSize(side, words)));
    }

    // Trim overlap from the cache, never from the selected occurrence.
    const current = text.trim().split(/\s+/);
    before.length -= overlapSize(before, current);
    after.splice(0, overlapSize(current, after));
    const prefix = before.length ? before.join(" ") + " " : "";
    const suffix = after.length ? " " + after.join(" ") : "";
    return selectionContext(prefix + text + suffix, prefix.length + start, prefix.length + end);
  }

  return { record, contextAt };
}

function captionSource(url, seconds) {
  const page = new URL(url);
  page.searchParams.delete("start");
  page.searchParams.set("t", `${Math.floor(seconds)}s`);
  if (page.hash.startsWith("#t=")) page.hash = "";
  return { url: page.href, title: document.title };
}

function enableYouTubeCaptions() {
  const highlight = "words-from-the-wild";
  // The language/settings hint also uses a caption window, with a gear icon.
  const captionSelector = ".ytp-caption-window-container .caption-window:not(:has(svg))";
  let timeline = captionTimeline();
  let currentVideo = null;
  let currentTrack = null;
  let active = null;

  function track(video) {
    // The document_start script may be absent on an already-loading page.
    const loaded = video ? window.getYouTubeCaptionTrack?.() : null;
    if (video !== currentVideo || currentTrack?.videoId !== loaded?.videoId ||
        currentTrack?.trackId !== loaded?.trackId) {
      currentVideo = video;
      timeline = captionTimeline();
    }
    currentTrack = loaded;
  }

  // Sample only the current player's caption windows, never the entire page.
  document.addEventListener("timeupdate", ({ target: video }) => {
    if (!video.matches?.("video.html5-main-video") || video.seeking || video.paused) return;
    const player = video.closest(".html5-video-player:not(.ad-showing)");
    const root = player?.querySelector(captionSelector);
    if (!root) return;
    const text = Array.from(root.querySelectorAll(".caption-visual-line"), (line) => line.textContent).join(" ").trim();
    if (!text) return;
    track(video);
    timeline.record(video.currentTime, text);
  }, true);

  function release(resume) {
    const session = active;
    active = null;
    CSS.highlights.delete(highlight);
    if (resume && session?.wasPlaying && session.video.isConnected &&
        session.video.paused && !session.video.ended && !session.video.seeking) {
      session.video.play().catch(() => {});
    }
  }

  function cancelSelection() {
    const pinned = active?.pinned;
    release(false);
    if (pinned && capturedSelection) clearSelection();
  }

  function reset() {
    track(null);
    cancelSelection();
  }

  document.addEventListener("yt-navigate-start", () => {
    reset();
    closeLookup();
  });
  document.addEventListener("emptied", ({ target }) => {
    if (target === currentVideo) reset();
  }, true);
  document.addEventListener("seeking", ({ target }) => {
    if (target === active?.video) cancelSelection();
  }, true);
  document.addEventListener("play", ({ target }) => {
    if (target === active?.video && !target.paused) cancelSelection();
  }, true);

  function wordAtPointer(event) {
    const segment = event.target.closest(".ytp-caption-segment");
    const root = segment?.closest(captionSelector);
    if (!root) return;
    const player = root.closest(".html5-video-player:not(.ad-showing)");
    const video = player?.querySelector("video.html5-main-video");
    if (!video || video.ended || video.seeking) return;
    if (active?.root !== root || active.words[0].range.collapsed || active.content !== root.textContent) {
      const caption = readCaption(root);
      if (!caption.words.length) return;
      const wasPlaying = active?.video === video ? active.wasPlaying : !video.paused;
      track(video);
      active = { ...caption, root, video, wasPlaying, content: root.textContent };
      if (!video.paused) video.pause();
    }
    return captionWordAt(active.words, event.clientX, event.clientY);
  }

  function mark(word) {
    const { anchor = word } = active;
    const start = Math.min(anchor.start, word.start);
    const end = Math.max(anchor.end, word.end);
    if (active.start === start && active.end === end && CSS.highlights.has(highlight)) return;
    active.start = start;
    active.end = end;
    active.range = anchor === word ? word.range : active.rangeFor(start, end);
    CSS.highlights.set(highlight, new Highlight(active.range));
  }

  window.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse" || active?.pinned || (event.buttons && !active?.anchor)) return;
    if (active?.anchor) {
      const word = captionWordAt(active.words, event.clientX, event.clientY);
      if (word) mark(word);
      return;
    }
    const word = wordAtPointer(event);
    if (word) mark(word);
    else if (active && !active.root.contains(event.target)) release(true);
    else if (active) CSS.highlights.delete(highlight);
  }, true);

  window.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    const word = wordAtPointer(event);
    if (!word) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    // A previous card may still own its dismissal callback on this same video.
    active = { ...active, pinned: false, anchor: word };
    clearSelection();
    mark(word);
  }, true);

  window.addEventListener("pointerup", (event) => {
    if (!active?.anchor || event.button !== 0) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const session = active;
    const word = captionWordAt(session.words, event.clientX, event.clientY);
    if (word) mark(word);
    session.anchor = null;
    session.pinned = true;
    const { video, text, start, end, range } = session;
    track(video);
    const context = currentTrack?.contextAt(video.currentTime, text, start, end)
      ?? timeline.contextAt(video.currentTime, text, start, end);
    showCapturedSelection(range, {
      container: session.root,
      context,
      source: captionSource(location.href, video.currentTime),
      onDismiss(event) {
        if (active !== session || !session.pinned) return;
        // A click on the video or its play button will toggle playback itself.
        const toggling = event?.target?.closest?.("video, .ytp-play-button");
        release(!toggling);
      },
    });
  }, true);

  for (const type of ["click", "dblclick"]) {
    window.addEventListener(type, (event) => {
      if (active?.pinned && active.root.contains(event.target)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }, true);
  }

  function cancelHover() {
    if (active && !active.pinned) release(true);
  }
  window.addEventListener("pointercancel", cancelHover);
  window.addEventListener("blur", cancelHover);
  document.addEventListener("pointerleave", cancelHover);
}

enableYouTubeCaptions();
