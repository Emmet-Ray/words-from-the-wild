import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const script = await readFile(new URL("../content/youtube-capture.js", import.meta.url), "utf8");
const trackUrl = "https://www.youtube.com/api/timedtext?v=abc&lang=en&signature=private";

function player() {
  const messages = [];
  const document = new EventTarget();
  const window = new EventTarget();
  const requests = [];
  window.fetch = () => new Promise((resolve) => requests.push(resolve));
  window.addEventListener("words-from-the-wild:captions", ({ detail }) => messages.push(JSON.parse(detail)));
  class XMLHttpRequest extends EventTarget {
    open() {}
  }
  runInNewContext(script, {
    window, document, XMLHttpRequest, URL, Request, CustomEvent, TextDecoder,
    location: new URL("https://www.youtube.com/watch?v=abc"),
  });
  return { document, window, messages, requests, XMLHttpRequest };
}

test("observes only player caption fetches, keeping the original response readable and URLs private", async () => {
  const { window, messages, requests } = player();
  for (const url of ["/api/other", "https://example.org/api/timedtext?v=abc", "/api/timedtext?v=other"]) {
    const result = window.fetch(url);
    requests.shift()(new Response("unrelated"));
    assert.equal(await (await result).text(), "unrelated");
  }
  assert.deepEqual(messages, []);
  const result = window.fetch(new Request(trackUrl));
  assert.equal(requests.length, 1);
  requests.shift()(new Response("captions"));
  assert.equal(await (await result).text(), "captions");
  await new Promise(setImmediate);
  assert.deepEqual(messages, [
    { videoId: "abc", trackId: JSON.stringify(["en", null, null, null]), body: "" },
    { videoId: "abc", trackId: JSON.stringify(["en", null, null, null]), body: "captions" },
  ]);
});

test("late responses cannot overwrite a translated XHR track or follow navigation", async () => {
  const { window, document, messages, requests, XMLHttpRequest } = player();
  const delayed = window.fetch(trackUrl);
  const xhr = new XMLHttpRequest();
  xhr.open("GET", trackUrl + "&tlang=zh-Hans");
  xhr.responseURL = trackUrl + "&tlang=zh-Hans";
  xhr.status = 200;
  xhr.responseType = "json";
  xhr.response = { events: [] };
  xhr.dispatchEvent(new Event("loadend"));
  requests.shift()(new Response("old track"));
  await delayed;
  await new Promise(setImmediate);
  assert.deepEqual(messages.at(-1), { videoId: "abc", trackId: JSON.stringify(["en", "zh-Hans", null, null]), body: '{"events":[]}' });
  xhr.open("GET", trackUrl);
  xhr.responseURL = trackUrl;
  document.dispatchEvent(new Event("yt-navigate-start"));
  xhr.dispatchEvent(new Event("loadend"));
  assert.equal(messages.at(-1).body, "");
});

test("the idle caption script can sample the player without the document_start script", async () => {
  const idle = await readFile(new URL("../content/youtube.js", import.meta.url), "utf8");
  const listeners = {};
  const events = { addEventListener(type, listener) { listeners[type] = listener; } };
  const root = { querySelectorAll: () => [{ textContent: "my senior thesis" }] };
  const video = {
    matches: () => true,
    closest: () => ({ querySelector: () => root }),
    currentTime: 53,
  };
  runInNewContext(idle, { document: events, window: events });
  assert.doesNotThrow(() => listeners.timeupdate({ target: video }));
});
