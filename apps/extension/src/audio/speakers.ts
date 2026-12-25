// 200 ms bins. 1 = microphone, 2 = meeting tab, 3 = overlapping sources.
export function sample(
  ctx: AudioContext,
  streams: MediaStream[],
  tab: boolean,
  bins: number[],
) {
  const inputs = streams.map((stream, i) => {
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 4096;
    ctx.createMediaStreamSource(stream).connect(analyser);
    return {
      analyser,
      mask: tab && i === 0 ? 2 : 1,
      buf: new Float32Array(4096),
    };
  });
  const start = performance.now();
  return window.setInterval(() => {
    const i = Math.floor((performance.now() - start) / 200);
    if (i > 9000) return;
    while (bins.length <= i) bins.push(0);
    for (const { analyser, mask, buf } of inputs) {
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const x of buf) sum += x * x;
      if (sum / buf.length > 0.00004) bins[i] |= mask;
    }
  }, 80);
}
// A standard WebM Void element keeps source activity with the recording.
// No chat, access tokens or caption text are embedded.
export function metadata(info: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(info));
  if (bytes.length > 180000) return new Blob([]);
  const n = bytes.length + 8;
  return new Blob([
    new Uint8Array([0xec, 0x10, n >> 16, (n >> 8) & 255, n & 255]),
    bytes,
    new Uint8Array([
      bytes.length >>> 24,
      bytes.length >>> 16,
      bytes.length >>> 8,
      bytes.length,
    ]),
    "MCP1",
  ]);
}
export function observeNames(id: string) {
  const start = Date.now();
  const seen = new WeakMap<Element, string>();
  const poll = setInterval(() => {
    for (const row of document.querySelectorAll(
      "[data-caption-speaker],.nMcdL,.iTTPOb[data-caption-id]",
    )) {
      if (!row.getClientRects().length) continue;
      const name = (
        row.getAttribute("data-caption-speaker") ||
        row.querySelector<HTMLElement>(".NWpY1d,.zs7s8d,[data-speaker-name]")
          ?.innerText ||
        ""
      ).trim();
      if (!name || name.length > 70 || /^(you|you \(.*\)|me)$/i.test(name))
        continue;
      const value = row.textContent || "";
      if (!value || seen.get(row) === value) continue;
      seen.set(row, value);
      chrome.runtime
        .sendMessage({ kind: "caption", id, name, at: Date.now() })
        .catch(() => clearInterval(poll));
    }
    if (Date.now() - start >= 1800000) end({ end: id });
  }, 350);
  function end(msg: { end: string }) {
    if (msg.end === id) {
      clearInterval(poll);
      chrome.runtime.onMessage.removeListener(end);
    }
  }
  chrome.runtime.onMessage.addListener(end);
}
