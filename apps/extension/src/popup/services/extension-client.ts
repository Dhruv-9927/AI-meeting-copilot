import { app, audio, read } from "../../shared/messages";
export async function call(kind: string, options?: unknown) {
  const r = await chrome.runtime.sendMessage({ kind, options });
  if (r?.error) throw Error(r.error);
  return r?.value;
}
export async function download(chat = false) {
  const d = await read();
  if (!d) throw Error("No recording");
  const blob = chat
    ? new Blob([JSON.stringify(d.messages, null, 2)], {
        type: "application/json",
      })
    : await audio();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download =
    "copilot-" + d.state.session!.startedAt + (chat ? ".json" : ".webm");
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export async function insert() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab.url !== app + "/meetings/new" || !tab.id)
    throw Error("Open the beta upload form first");
  const d = await read();
  if (!d?.state.audioAvailable || d.state.status !== "completed")
    throw Error("Stop first");
  const session = d.state.session!;
  const blob = await audio();
  if (!blob.size || blob.size > 25 * 1024 * 1024)
    throw Error("Check the downloaded file size");
  const base64 = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1]);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    args: [app, base64, session.title, session.startedAt] as [
      string,
      string,
      string,
      number,
    ],
    func: (origin, raw, title, time) => {
      if (location.href !== origin + "/meetings/new") return false;
      const input = document.querySelector<HTMLInputElement>(
        'input[type=file][accept*=".webm"]',
      );
      if (!input || input.disabled || input.files?.length) return false;
      const set = (el: HTMLInputElement | null, value: string) => {
        if (!el) return;
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          "value",
        )!.set!.call(el, value);
        el.dispatchEvent(new Event("input", { bubbles: true }));
      };
      const name = document.querySelector<HTMLInputElement>(
        'input[placeholder="Weekly product sync"]',
      );
      if (!name?.value) set(name, title);
      set(
        document.querySelector("input[type=datetime-local]"),
        new Date(time + 19800000).toISOString().slice(0, 16),
      );
      const dt = new DataTransfer();
      dt.items.add(
        new File(
          [Uint8Array.from(atob(raw), (c) => c.charCodeAt(0))],
          "meeting.webm",
          { type: "audio/webm" },
        ),
      );
      input.files = dt.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    },
  });
  if (!result)
    throw Error(
      "Sign in and choose Upload recording with an empty file field.",
    );
}
