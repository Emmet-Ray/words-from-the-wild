// Runs in the page at document_start. Only copy the player's own timedtext
// responses. Never forward signed URLs, request headers or player credentials.
(() => {
  const eventName = "words-from-the-wild:captions";
  const maxLength = 8 * 1024 * 1024;
  let latest = 0;
  document.addEventListener("yt-navigate-start", () => { latest++; });

  function observe(url) {
    if (typeof url !== "string" || !url.includes("/api/timedtext")) return;
    let request;
    try {
      request = new URL(url, location.href);
    } catch {
      return;
    }
    if (request.origin !== location.origin || request.pathname !== "/api/timedtext") return;
    const params = request.searchParams;
    const videoId = params.get("v");
    const playing = new URL(location.href).searchParams.get("v");
    if (!videoId || (playing && videoId !== playing)) return;
    // Manual, automatic and translated tracks may share the same language.
    const trackId = JSON.stringify(["lang", "tlang", "kind", "name"].map((key) => params.get(key)));
    const id = ++latest;
    function publish(body) {
      if (id !== latest || typeof body !== "string" || body.length > maxLength) return;
      const detail = JSON.stringify({ videoId, trackId, body });
      window.dispatchEvent(new CustomEvent(eventName, { detail }));
    }
    // Drop the previous language even if the replacement fails or is empty.
    publish("");
    return publish;
  }

  const fetch = window.fetch;
  window.fetch = function (input, ...args) {
    const result = fetch.call(this, input, ...args);
    const url = input instanceof Request ? input.url : input instanceof URL ? input.href : input;
    const publish = observe(url);
    if (publish) {
      result.then((response) => {
        if (response.ok && !response.redirected && Number(response.headers.get("content-length")) <= maxLength) {
          return response.clone().text().then(publish);
        }
      }).catch(() => {});
    }
    return result;
  };

  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url, ...args) {
    const result = open.call(this, method, url, ...args);
    const publish = observe(url instanceof URL ? url.href : url);
    if (publish) {
      this.addEventListener("loadend", () => {
        if (this.status !== 200 || this.responseURL !== new URL(url, location.href).href) return;
        if (!this.responseType || this.responseType === "text") publish(this.responseText);
        else if (this.responseType === "json") publish(JSON.stringify(this.response));
        else if (this.responseType === "arraybuffer" && this.response?.byteLength <= maxLength) {
          publish(new TextDecoder().decode(this.response));
        }
      }, { once: true });
    }
    return result;
  };
})();
