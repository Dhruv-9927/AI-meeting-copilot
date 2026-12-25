// Serialized by chrome.scripting. Only inspect known chat rows added after opt-in.
export function observe(id: string) {
  const selector =
    '[data-message-id], [data-tid="chat-pane-message"], .chat-item-container';
  const seen = new Set<string>();
  const marked = new WeakSet<Element>();
  function inspect(row: Element, previous = false) {
    const key = row.getAttribute("data-message-id") || row.id;
    if (marked.has(row) || (key && seen.has(key))) return;
    // Meet places pin hints and controls beside the bubble. Never read the whole row.
    const bubble = location.hostname === "meet.google.com"
      ? row.querySelector<HTMLElement>(".ptNLrf > div:first-child")
      : null;
    const body = bubble ?? row.querySelector<HTMLElement>(
      '[data-message-text],.iTTPOb,.oIy2qc,[data-tid="chat-pane-message-content"],.chat-message__text-content,.chat-item__chat-info-msg',
    );
    const text = body?.innerText.trim().slice(0, 3000);
    if (
      !previous &&
      (!text ||
        !body?.getClientRects().length ||
        body.closest("[aria-hidden=true]") ||
        body.checkVisibility?.({
          checkOpacity: true,
          checkVisibilityCSS: true,
        }) === false)
    )
      return;
    marked.add(row);
    if (key) seen.add(key);
    if (previous) return;
    const sender =
      row
        .querySelector<HTMLElement>(
          '[data-sender-name],.YTbUzc,[data-tid="message-author-name"],.chat-item__sender',
        )
        ?.innerText.trim()
        .slice(0, 120) || null;
    const links = Array.from(body!.querySelectorAll("a"))
      .map((a) => a.href)
      .filter((u) => /^https?:/.test(u) && u.length < 500)
      .slice(0, 5);
    void chrome.runtime
      .sendMessage({
        kind: "line",
        id,
        item: {
          text,
          sender,
          links,
          timestamp: row.querySelector("time")?.dateTime || null,
        },
      })
      .catch(() => observer.disconnect());
  }
  document.querySelectorAll(selector).forEach((r) => inspect(r, true));
  const observer = new MutationObserver((records) => {
    for (const r of records)
      for (const node of r.type === "characterData" ? [r.target] : r.addedNodes) {
        const el = node instanceof Element ? node : node.parentElement;
        const row = el?.closest(".RLrADb[data-message-id]") ?? el?.closest(selector);
        if (row) inspect(row);
        el?.querySelectorAll(selector).forEach((n) => inspect(n));
      }
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true });
  function end(m: { end: string }) {
    if (m.end === id) {
      observer.disconnect();
      chrome.runtime.onMessage.removeListener(end);
    }
  }
  chrome.runtime.onMessage.addListener(end);
  setTimeout(() => end({ end: id }), 1800000);
}
