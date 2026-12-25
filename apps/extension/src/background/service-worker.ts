import { observe } from "../chat/observer";
import { platform, read, store } from "../shared/messages";
import type { CaptureOptions, RecordingSession } from "../shared/types";
const path = "src/offscreen/offscreen.html";
const current = async () =>
  (await chrome.storage.session.get("session")).session as
    RecordingSession | undefined;
const exists = async () =>
  (
    await chrome.runtime.getContexts({
      contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
    })
  ).length > 0;
const tell = (kind: string, args = {}) =>
  chrome.runtime.sendMessage({ to: "recorder", kind, ...args });
async function reset(session: RecordingSession) {
  if ((await current())?.id !== session.id) return;
  await chrome.storage.session.remove("session");
  await chrome.action.setBadgeText({ text: "" });
  if (session.options.chat || session.platform === "google-meet")
    await chrome.tabs
      .sendMessage(session.tabId, { end: session.id })
      .catch(() => {});
}
async function stop(error = "") {
  const session = await current();
  if (session && (await exists())) await tell("stop", { error });
  if (session) await reset(session);
}
import { account, upload, sync, isBusy } from "./upload";
import { observeNames } from "../audio/speakers";
let locked = false;
let check: Promise<string> | undefined,
  checkedAt = 0;
function preparedAccount() {
  if (!check || Date.now() - checkedAt > 15000) {
    checkedAt = Date.now();
    const currentCheck = account();
    check = currentCheck;
    currentCheck.catch(() => {
      if (check === currentCheck) check = undefined;
    });
  }
  return check;
}
async function start(options: CaptureOptions) {
  if (locked) throw Error("Already starting");
  locked = true;
  try {
    if (
      !options.consent ||
      !(options.tabAudio || options.microphone || options.chat)
    )
      throw Error("Choose sources and confirm permission");
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (!tab.id || !tab.url?.startsWith("https://"))
      throw Error("Choose an HTTPS meeting tab");
    const service = platform(tab.url);
    if (options.chat && service === "unknown")
      throw Error(
        "Chat requires Meet, Teams or Zoom. Turn chat off for other tabs.",
      );
    if ((await current()) || (await read()))
      throw Error("Clear previous capture first");
    if (await exists()) await chrome.offscreen.closeDocument();
    const owner =
      options.autoUpload && (options.tabAudio || options.microphone)
        ? await preparedAccount()
        : undefined;
    const stream = options.tabAudio
      ? await new Promise<string>((resolve, reject) =>
          chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id }, (id) =>
            chrome.runtime.lastError
              ? reject(Error(chrome.runtime.lastError.message))
              : resolve(id),
          ),
        )
      : "";
    if (options.tabAudio && !stream)
      throw Error("Reopen the extension on the meeting tab");
    await chrome.offscreen.createDocument({
      url: path,
      reasons: [chrome.offscreen.Reason.USER_MEDIA],
      justification: "Mix consented meeting audio while the popup is closed",
    });
    const session: RecordingSession = {
      options,
      owner,
      id: crypto.randomUUID(),
      platform: service,
      title: tab.title?.slice(0, 160) || "Meeting",
      tabId: tab.id,
      startedAt: Date.now(),
      endedAt: null,
    };
    await chrome.storage.session.set({ session });
    try {
      if (!(await tell("start", { session, stream })))
        throw Error("Capture failed. Check microphone permission.");
      if (service === "google-meet" && options.tabAudio)
        await chrome.scripting
          .executeScript({
            target: { tabId: tab.id },
            func: observeNames,
            args: [session.id],
          })
          .catch(() => {});
      if (options.chat)
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: observe,
          args: [session.id],
        });
      if ((await current())?.id === session.id) {
        await chrome.action.setBadgeBackgroundColor({ color: "#c02942" });
        await chrome.action.setBadgeText({ text: "REC" });
      }
    } catch (e) {
      await stop("Capture failed").catch(() => reset(session));
      throw e;
    }
  } finally {
    locked = false;
  }
}
async function route(m: any, s: chrome.runtime.MessageSender) {
  if (s.url === chrome.runtime.getURL(path) && m.kind === "finished") {
    await reset(m.session);
    if (m.session.owner && m.session.options.autoUpload) await upload();
    return;
  }
  if (m.kind === "caption") {
    const a = await current();
    if (
      a &&
      a.id === m.id &&
      a.platform === "google-meet" &&
      s.tab?.id === a.tabId &&
      s.frameId === 0 &&
      typeof m.name === "string" &&
      m.name.length <= 70
    )
      return tell("caption", { name: m.name, at: m.at, id: a.id });
    return;
  }
  if (m.kind === "line") {
    const active = await current();
    if (
      active?.id === m.id &&
      active?.tabId === s.tab?.id &&
      s.frameId === 0 &&
      active?.options.chat
    )
      return tell("chat", { id: m.id, item: m.item });
    return;
  }
  if (!s.url?.startsWith(chrome.runtime.getURL("popup.html"))) return;
  if (m.kind === "prepare") {
    await preparedAccount();
    return;
  }
  if (m.kind === "start") return start(m.options);
  if (m.kind === "stop") return stop();
  if (m.kind === "retry") {
    if (m.options?.consent !== true) throw Error("Confirm upload permission");
    await upload();
    return;
  }
  if (m.kind === "clear") {
    if (isBusy()) throw Error("Wait for upload to finish");
    await chrome.action.setBadgeText({ text: "" });
    if (locked || (await current())) throw Error("Stop recording first");
    if (await exists()) await chrome.offscreen.closeDocument();
    await store((s) => s.clear());
    return;
  }
  if (m.kind === "status") {
    const active = await current();
    if (active && !(await exists())) await reset(active);
    const d = await read();
    if (d && d.state.status !== "completed" && !locked && !(await current())) {
      d.state.status = "completed";
      d.state.error = "Capture interrupted. Partial audio may be available.";
      d.state.audioAvailable = d.parts > 0;
      if (d.state.session) d.state.session.endedAt = Date.now();
      await store((s) => s.put(d, "state"));
      d.state.tabAudioActive =
        d.state.chatActive =
        d.state.microphoneActive =
          false;
    }
    if (d) {
      d.sync = await sync();
      d.uploading = isBusy();
    }
    if (d) d.messages = d.messages.slice(-5);
    return d;
  }
}
chrome.runtime.onMessage.addListener((m, s, reply) => {
  if (m.to) return;
  route(m, s).then(
    (value) => reply({ value }),
    (e) => reply({ error: e.message }),
  );
  return true;
});
async function left(id: number) {
  if ((await current())?.tabId === id)
    await stop("Meeting tab closed or reloaded");
}
chrome.tabs.onRemoved.addListener((id) => void left(id));
chrome.tabs.onUpdated.addListener((id, change) => {
  if (change.status === "loading" || change.url) void left(id);
});
chrome.commands.onCommand.addListener((name) => {
  if (name === "stop-capture") void stop();
});
