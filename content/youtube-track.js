// YouTube JSON3 events can contain a whole line, individual timed words,
// or just a window update. Keep only text and playback times.
function parseCaptionTrack(body) {
  const { events } = JSON.parse(body);
  if (!Array.isArray(events)) return [];
  const cues = [];
  for (const event of events) {
    const start = event?.tStartMs;
    if (!Number.isFinite(start) || start < 0 || !Array.isArray(event.segs)) continue;
    const text = event.segs.map((seg) => typeof seg?.utf8 === "string" ? seg.utf8 : "")
      .join("").replace(/\s+/g, " ").trim();
    if (!text) continue;
    const duration = Number.isFinite(event.dDurationMs) ? event.dDurationMs : 0;
    cues.push({ start, end: start + Math.max(0, duration), text });
  }
  return cues.sort((a, b) => a.start - b.start);
}

function trackContext(cues, time, text, start, end) {
  const now = time * 1000;
  const visible = text.replace(/\s+/g, " ").trim();
  if (!visible || !cues.length) return null;

  // Find the last cue that has started. Include the preceding cue for
  // two-line rolling captions and the following text for partial ASR lines.
  let low = 0;
  let high = cues.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (cues[mid].start <= now) low = mid + 1;
    else high = mid;
  }
  let first = Math.max(0, low - 1);
  while (first > 0 && cues[first - 1].end >= now - 15000) first--;

  let nearby = "";
  let activeStart;
  let activeEnd;
  for (let i = first; i < cues.length && cues[i].start <= now + 15000; i++) {
    const cue = cues[i];
    if (nearby) nearby += " ";
    const offset = nearby.length;
    nearby += cue.text;
    const until = cue.end > cue.start ? cue.end : (cues[i + 1]?.start ?? cue.start + 5000);
    if (cue.start <= now && now < until) {
      activeStart = offset;
      activeEnd = nearby.length;
    }
  }
  if (activeStart === undefined) return null;

  // Match the entire on-screen caption against the active cue, not the
  // selected word. Preserve the DOM spelling, whitespace and exact offsets.
  let match = -1;
  for (let i = nearby.indexOf(visible); i !== -1 && i < activeEnd; i = nearby.indexOf(visible, i + 1)) {
    if (i + visible.length <= activeStart) continue;
    // Do not match a short English word inside another word ("is" in "this").
    if (/[a-z0-9]/i.test(nearby.charAt(i - 1)) && /^[a-z0-9]/i.test(visible)) continue;
    if (/[a-z0-9]/i.test(nearby.charAt(i + visible.length)) && /[a-z0-9]$/i.test(visible)) continue;
    if (match !== -1) return null;
    match = i;
  }
  if (match < 0) return null;
  const full = nearby.slice(0, match) + text + nearby.slice(match + visible.length);
  return selectionContext(full, match + start, match + end);
}

// Installed before the player starts. Page events are untrusted and can only
// supply candidate text. Lookup and save still require trusted user clicks.
{
  let loaded = null;
  document.addEventListener("yt-navigate-start", () => { loaded = null; });
  window.addEventListener("words-from-the-wild:captions", ({ detail }) => {
    if (typeof detail !== "string" || detail.length > 12 * 1024 * 1024) return;
    try {
      const { videoId, trackId, body } = JSON.parse(detail);
      if (!videoId || videoId !== youtubeVideoId() || typeof trackId !== "string" ||
          typeof body !== "string") return;
      let cues = [];
      loaded = {
        videoId,
        trackId,
        contextAt: (time, text, start, end) => trackContext(cues, time, text, start, end),
      };
      if (body) cues = parseCaptionTrack(body);
    } catch {
      // Empty, malformed or unsupported tracks leave the rolling cache available.
    }
  });

  // Expose a single optional accessor in the extension's isolated world.
  window.getYouTubeCaptionTrack = () => loaded && loaded.videoId === youtubeVideoId() ? loaded : null;
}

function youtubeVideoId() {
  const url = new URL(location.href);
  return url.searchParams.get("v") ?? url.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1];
}
