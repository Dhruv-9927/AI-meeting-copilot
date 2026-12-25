import { app, read, store, audio } from "../shared/messages";

const api = "https://copilot-agls2kgxgiirm.centralindia.cloudapp.azure.com";
export type Sync = {
  stage: string;
  meeting?: string;
  owner?: string;
  failed?: boolean;
};
export const sync = (): Promise<Sync | undefined> =>
  store((s) => s.get("sync"));
let uploading = false;
export const isBusy = () => uploading;

// Runs only in the isolated world of the exact signed-in beta origin.
// Session credentials stay in that tab and are never returned to the extension.
async function action(
  origin: string,
  host: string,
  op: string,
  user: string,
  id: string,
  body: string,
) {
  if (location.origin !== origin || window.top !== window)
    return { error: "Wrong site" };
  try {
    const key = "sb-" + new URL(host).hostname.split(".")[0] + "-auth-token";
    const session = JSON.parse(localStorage.getItem(key) || "null");
    if (!session?.access_token)
      return { error: "Sign in to the Copilot beta in this Chrome profile." };
    const headers = { Authorization: "Bearer " + session.access_token };
    const send = (path: string, init: RequestInit = {}) =>
      fetch(host + path, {
        ...init,
        headers: { ...headers, ...init.headers },
        redirect: "error",
        credentials: "omit",
        signal: AbortSignal.timeout(25000),
      });
    const me = await send("/auth/me");
    if (!me.ok) return { error: "Sign in to the Copilot beta and retry." };
    const owner = (await me.json()).id;
    if (!owner || (user && user !== owner))
      return { error: "Return to the original beta account to upload." };
    if (op === "account") return { owner };
    if (op === "create") {
      const res = await send("/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });
      if (!res.ok)
        return { error: "Could not create the meeting. Retry upload." };
      return { meeting: (await res.json()).id };
    }
    if (!/^[0-9a-f-]{36}$/.test(id)) return { error: "Invalid meeting" };
    const path = "/meetings/" + id;
    const meeting = await send(path);
    if (!meeting.ok)
      return {
        error: "Meeting unavailable. Check the dashboard before retrying.",
      };
    const row = await meeting.json();
    if (row.status === "failed")
      return {
        error: "Processing failed. Check this meeting on the dashboard.",
      };
    if (row.status !== "recording") return { queued: true };
    if (op === "upload") {
      if (row.audio_path !== owner + "/" + id + "/recording.webm")
        return { error: "Recording path mismatch" };
      const bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
      const res = await send(
        "/storage/v1/object/meeting-audio/" + row.audio_path,
        {
          method: "POST",
          headers: { "Content-Type": "audio/webm", "x-upsert": "false" },
          body: bytes,
        },
      );
      if (
        !res.ok &&
        res.status !== 409 &&
        !(
          res.status === 400 &&
          /duplicate|already exists/i.test(await res.text())
        )
      )
        return { error: "Storage upload failed. Your local copy is safe." };
    }
    const res = await send(path + "/process", { method: "POST" });
    return res.ok
      ? { queued: true }
      : { error: "Audio saved. Retry to start processing." };
  } catch {
    return { error: "Connection interrupted. Reopen the beta and retry." };
  }
}
async function target() {
  const tabs = await chrome.tabs.query({ url: app + "/*" });
  const tab = tabs.find(
    (t) =>
      t.status === "complete" &&
      !t.discarded &&
      !t.url?.startsWith(app + "/login"),
  );
  if (!tab?.id)
    throw Error("Open the signed-in beta dashboard in Chrome first.");
  return tab.id;
}
async function invoke(
  tabId: number,
  op: string,
  user = "",
  id = "",
  body = "",
) {
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId },
    world: "ISOLATED",
    func: action,
    args: [app, api, op, user, id, body],
  });
  if (!result || result.error)
    throw Error(result?.error || "Reopen the signed-in dashboard.");
  return result;
}
export async function account() {
  const user = (await invoke(await target(), "account")).owner;
  if (!user) throw Error("Sign in to the beta first.");
  return user as string;
}
async function save(value: Sync) {
  await store((s) => s.put(value, "sync"));
  await chrome.action.setBadgeText({
    text: value.failed ? "!" : value.stage === "Queued" ? "OK" : "↑",
  });
}
export async function upload() {
  if (uploading) return;
  uploading = true;
  let state: Sync = { stage: "Connecting" };
  try {
    const d = await read(),
      s = d?.state.session;
    if (
      !d?.state.audioAvailable ||
      !s ||
      d.state.status !== "completed" ||
      !s.options.consent
    )
      return;
    state = (await sync()) || { stage: "Connecting", owner: s.owner };
    if (state.stage === "Queued") return;
    state.failed = false;
    state.stage = "Connecting";
    await save(state);
    let tab: number;
    try {
      tab = await target();
    } catch {
      const t = await chrome.tabs.create({ url: app + "/", active: false });
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => setTimeout(r, 500));
        if ((await chrome.tabs.get(t.id!)).status === "complete") break;
      }
      tab = await target();
    }
    if (!state.owner) state.owner = (await invoke(tab, "account")).owner;
    if (!state.owner) throw Error("Sign in first");
    const blob = await audio();
    if (!blob.size || blob.size > 25 * 1024 * 1024)
      throw Error("Check the recording file size.");
    if (!state.meeting) {
      state.stage = "Creating meeting";
      await save(state);
      state.meeting = (
        await invoke(
          tab,
          "create",
          state.owner,
          "",
          JSON.stringify({
            title: s.title.trim() || "Meeting",
            extension: "webm",
            consent: true,
            capture_id: s.id,
            meeting_at: new Date(s.startedAt).toISOString(),
          }),
        )
      ).meeting;
      if (!state.meeting) throw Error("Meeting could not be saved");
    }
    state.stage = "Uploading audio";
    await save(state);
    const raw = new Uint8Array(await blob.arrayBuffer());
    let str = "";
    for (let i = 0; i < raw.length; i += 16384)
      str += String.fromCharCode(...raw.subarray(i, i + 16384));
    const res = await invoke(
      tab,
      "upload",
      state.owner,
      state.meeting,
      btoa(str),
    );
    if (!res.queued) throw Error("Check processing on the dashboard.");
    state.stage = "Queued";
    await save(state);
    const page = await chrome.tabs.get(tab).catch(() => undefined);
    if (page?.url === app + "/" || page?.url === app + "/meetings")
      await chrome.tabs.reload(tab).catch(() => {});
  } catch (e) {
    state.stage =
      e instanceof Error && e.message.length < 110
        ? e.message
        : "Upload interrupted. Reopen the dashboard and retry.";
    state.failed = true;
    await save(state);
  } finally {
    uploading = false;
  }
}
