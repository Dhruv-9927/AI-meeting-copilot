import { mix } from "../audio/audio-mixer";
import { store, type Snapshot } from "../shared/messages";
import {
  INITIAL_RECORDING_STATE,
  type RecordingSession,
} from "../shared/types";
let data: Snapshot,
  ctx: AudioContext | undefined,
  rec: MediaRecorder | undefined,
  streams: MediaStream[] = [],
  timer = 0,
  bytes = 0;
import { sample, metadata } from "../audio/speakers";
const bins: number[] = [],
  names: [number, string][] = [];
let meter = 0;
let pending = Promise.resolve(),
  ending: Promise<void> | undefined;
function save(blob?: Blob) {
  const snapshot = structuredClone(data);
  pending = pending
    .then(async () => {
      await store((s) => {
        if (blob) s.put(blob, snapshot.parts);
        return s.put(snapshot, "state");
      });
    })
    .catch(() => {
      void stop("Storage full. Check the recovered audio before use.");
    });
}
async function finish(error: string) {
  clearTimeout(timer);
  clearInterval(meter);
  data.state.status = "stopping";
  if (rec && rec.state !== "inactive")
    await new Promise<void>((resolve) => {
      rec!.onstop = () => resolve();
      rec!.stop();
    });
  streams.forEach((s) => s.getTracks().forEach((t) => t.stop()));
  await ctx?.close();
  await pending;
  Object.assign(data.state, {
    status: "completed",
    error: error || null,
    tabAudioActive: false,
    microphoneActive: false,
    chatActive: false,
    audioAvailable: data.parts > 0,
  });
  data.state.session!.endedAt = Date.now();
  if (data.parts) {
    const o = data.state.session!.options;
    data.parts++;
    save(
      metadata({
        mic: o.microphone,
        tab: o.tabAudio,
        bins: bins.join(""),
        names,
      }),
    );
    await pending;
  }
  save();
  await pending;
  await chrome.runtime.sendMessage({
    kind: "finished",
    session: data.state.session,
  });
}
function stop(error = "") {
  return (ending ??= finish(error));
}
async function start(session: RecordingSession, id: string) {
  if (data) throw Error("Capture already open");
  const o = session.options;
  data = {
    state: { ...INITIAL_RECORDING_STATE, session, status: "starting" },
    messages: [],
    parts: 0,
  };
  try {
    if (o.tabAudio || o.microphone) {
      ctx = new AudioContext({ latencyHint: "interactive" });
      const stream = await mix(id, o.microphone, streams, ctx);
      if (ending) {
        streams.forEach((s) => s.getTracks().forEach((t) => t.stop()));
        throw Error("Capture cancelled");
      }
      rec = new MediaRecorder(stream, {
        mimeType: "audio/webm;codecs=opus",
        audioBitsPerSecond: 64000,
      });
      rec.ondataavailable = (e) => {
        if (!e.data.size) return;
        bytes += e.data.size;
        data.parts++;
        save(e.data);
        if (bytes >= 24 * 1024 * 1024) void stop("Size limit reached");
      };
      rec.onerror = () => void stop("Audio capture interrupted");
      streams.forEach((s) =>
        s
          .getTracks()
          .forEach((t) => (t.onended = () => void stop("Audio source ended"))),
      );
      const recorder = rec;
      const firstChunk = new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(
          () => reject(Error("Audio did not start")),
          8000,
        );
        function ready(event: BlobEvent) {
          if (!event.data.size) return;
          clearTimeout(timeout);
          recorder.removeEventListener("dataavailable", ready);
          resolve();
        }
        recorder.addEventListener("dataavailable", ready);
      });
      session.startedAt = Date.now();
      recorder.start(500);
      meter = sample(ctx, streams, o.tabAudio, bins);
      await firstChunk;
      if (ending) return;
    }
    Object.assign(data.state, {
      status: "recording",
      tabAudioActive: o.tabAudio,
      microphoneActive: o.microphone,
      chatActive: o.chat,
    });
    if (!rec) session.startedAt = Date.now();
    timer = window.setTimeout(
      () => void stop("30 minute limit reached"),
      Math.max(0, 1800000 - (Date.now() - session.startedAt)),
    );
    save();
    await pending;
  } catch (e) {
    await stop(
      "Could not start. Check microphone access and reopen on the meeting tab.",
    );
    throw e;
  }
}
chrome.runtime.onMessage.addListener((m, s, reply) => {
  if (
    m.to !== "recorder" ||
    s.url !== chrome.runtime.getURL("service-worker.js")
  )
    return;
  if (m.kind === "caption") {
    const s = data?.state.session;
    if (
      s &&
      data.state.status === "recording" &&
      s.id === m.id &&
      names.length < 550 &&
      typeof m.name === "string" &&
      m.name.length <= 70
    ) {
      const last = names.at(-1);
      const t = Math.max(0, Date.now() - s.startedAt);
      if (!last || last[1] !== m.name || t - last[0] >= 650)
        names.push([t, m.name]);
      data.captions = names.length;
    }
    reply(true);
    return;
  }
  if (m.kind === "chat") {
    if (
      data?.state.status === "recording" &&
      data.state.chatActive &&
      data.state.session?.id === m.id &&
      data.messages.length < 2000
    ) {
      data.messages.push({
        ...m.item,
        sessionId: m.id,
        id: crypto.randomUUID(),
        platform: data.state.session!.platform,
        capturedAt: new Date().toISOString(),
      });
      data.state.chatCount++;
      save();
    }
    reply(true);
    return;
  }
  const job = m.kind === "start" ? start(m.session, m.stream) : stop(m.error);
  job.then(
    () => reply(true),
    () => reply(false),
  );
  return true;
});
