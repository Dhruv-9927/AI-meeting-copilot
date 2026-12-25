import { useState, useEffect } from "react";
import { app, platform, type Snapshot } from "../shared/messages";
import { INITIAL_RECORDING_STATE, type CaptureOptions } from "../shared/types";
import { call, download, insert } from "./services/extension-client";
import Header from "./components/Header";
import RecordingControls from "./components/RecordingControls";
import ConsentPanel from "./components/ConsentPanel";
import RecordingTimer from "./components/RecordingTimer";
import CaptureStatus from "./components/CaptureStatus";
import ErrorMessage from "./components/ErrorMessage";
import DownloadPanel from "./components/DownloadPanel";
import ChatPreview from "./components/ChatPreview";
const initial = {
  tabAudio: true,
  microphone: false,
  chat: false,
  consent: false,
  autoUpload: true,
};
export default function App() {
  const [options, change] = useState<CaptureOptions>(initial),
    [snapshot, set] = useState<Snapshot>(),
    [tab, select] = useState<chrome.tabs.Tab>(),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [sent, done] = useState(false);
  const state = snapshot?.state ?? INITIAL_RECORDING_STATE,
    s = state.session;
  const active = !!s && state.status !== "completed";
  const [permission, setPermission] = useState<PermissionState>();
  useEffect(() => {
    let active = true;
    let status: PermissionStatus | undefined;
    const update = () => setPermission(status?.state);
    navigator.permissions.query({ name: "microphone" as PermissionName }).then(result => {
      if (!active) return;
      status = result;
      update();
      status.addEventListener("change", update);
    }).catch(() => {});
    return () => {
      active = false;
      status?.removeEventListener("change", update);
    };
  }, []);
  useEffect(() => {
    if (!tab?.id || location.search === "?mic") return;
    const key = "micSetup:" + tab.id;
    let active = true;
    void chrome.storage.session.get(key).then(values => {
      const saved = values[key];
      if (!active || !saved) return;
      void chrome.storage.session.remove(key);
      if (saved.url === tab.url && Date.now() - saved.time < 300000)
        change({ ...initial, microphone: true, tabAudio: saved.tabAudio, chat: saved.chat === true, autoUpload: saved.autoUpload });
    });
    return () => { active = false; };
  }, [tab?.id, tab?.url]);
  const refresh = async () => set(await call("status"));
  useEffect(() => {
    if (location.search === "?mic") return;
    chrome.tabs
      .query({ currentWindow: true, active: true })
      .then(([t]) => select(t));
    const activated = () =>
      chrome.tabs
        .query({ currentWindow: true, active: true })
        .then(([t]) => select(t));
    chrome.tabs.onActivated.addListener(activated);
    const tick = () =>
      refresh().catch(() => fail("Reopen the extension to reconnect"));
    tick();
    const id = setInterval(tick, 1200);
    return () => {
      clearInterval(id);
      chrome.tabs.onActivated.removeListener(activated);
    };
  }, []);
  useEffect(() => {
    if (
      !s &&
      options.autoUpload &&
      (options.microphone || options.tabAudio)
    )
      void call("prepare").catch(() => {});
  }, [s, options]);
  async function run(job: () => Promise<unknown>) {
    wait(true);
    fail("");
    try {
      await job();
      await refresh();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  if (location.search === "?mic")
    return (
      <main>
        <h1>Microphone access</h1>
        {permission === "granted" || sent ? (
          <>
            <p role="status">Microphone access granted. Return to your meeting and reopen Copilot.</p>
            <button onClick={() => window.close()}>Close setup</button>
          </>
        ) : permission === "denied" ? (
          <p role="alert">Microphone blocked. Allow microphone access for this extension in Chrome settings, then reopen setup.</p>
        ) : (
          <>
            <p>Allow microphone access for Copilot. This check saves no audio.</p>
            <button disabled={busy} onClick={async () => {
              wait(true);
              fail("");
              try {
                const check = await navigator.mediaDevices.getUserMedia({ audio: true });
                check.getTracks().forEach(t => t.stop());
                done(true);
              } catch (e) {
                fail((e as Error).message);
              } finally {
                wait(false);
              }
            }}>Allow microphone</button>
          </>
        )}
        <p>{error}</p>
      </main>
    );
  const eligible =
    tab?.url?.startsWith("https://") && !tab.url.startsWith(app + "/");
  return (
    <main>
      <Header
        mockMode={false}
        platform={s?.platform ?? platform(tab?.url)}
        meetingTitle={s?.title ?? tab?.title}
      />
      <ErrorMessage message={error || null} onDismiss={() => fail("")} />
      {state.error && <p role="alert">{state.error}</p>}
      {!s && (
        <>
          <p>
            Keep the signed-in beta dashboard open in this Chrome profile for
            automatic upload. Select My microphone to include yourself. Turn on
            Meet captions for participant names.
          </p>
          <ConsentPanel options={options} disabled={busy} onChange={change} />
          {!options.microphone && options.tabAudio && (
            <p role="alert">
              Your microphone is off. A solo Meet may record silence.
            </p>
          )}
          {options.microphone && (permission === "granted" ? (
            <p role="status">Microphone access granted. You can start capture after consent.</p>
          ) : (
            <button className="secondary" disabled={busy} onClick={async () => {
              if (tab?.id) await chrome.storage.session.set({
                ["micSetup:" + tab.id]: { url: tab.url, time: Date.now(), tabAudio: options.tabAudio, chat: options.chat, autoUpload: options.autoUpload }
              });
              await chrome.tabs.create({url: chrome.runtime.getURL("popup.html?mic")});
            }}>
              {permission === "denied" ? "Microphone blocked — view help" : "Set up microphone access"}
            </button>
          ))}
          {!eligible && <p>Open an HTTPS meeting tab to capture.</p>}
          <p>
            Up to 30 minutes. Chat captures visible new messages only. Keep the
            chat panel open.
          </p>
        </>
      )}
      {!!s && (
        <RecordingTimer
          startedAt={s.startedAt}
          endedAt={s.endedAt}
          status={state.status}
        />
      )}
      {(!s || active) && (
        <RecordingControls
          status={busy && !s ? "starting" : state.status}
          canStart={
            !!eligible &&
            options.consent &&
            (options.tabAudio || options.microphone || options.chat)
          }
          busy={busy}
          onStart={() =>
            run(async () => {
              await call("start", options);
              change(initial);
            })
          }
          onStop={() => run(() => call("stop"))}
        />
      )}
      {active && (
        <>
          {state.status === "recording" && (
            <strong role="status">
              {s?.options.tabAudio || s?.options.microphone
                ? "Recording · ready to speak"
                : "Chat capture active"}
            </strong>
          )}
          <CaptureStatus state={state} />
          <p>
            {snapshot?.captions
              ? "Meet speaker activity detected"
              : "Using audio sources · no Meet names detected"}
          </p>
          <p>
            Stop with Alt + Shift + X. Leaving a call may keep the tab open.
            Stop capture explicitly.
          </p>
        </>
      )}
      {s?.options.chat && (
        <ChatPreview
          messages={snapshot?.messages ?? []}
          chatCount={state.chatCount}
          chatActive={state.chatActive}
        />
      )}
      {s && !active && (
        <>
          {state.audioAvailable && (
            <section>
              <h2>
                {snapshot?.sync?.stage === "Queued"
                  ? "Sent to dashboard"
                  : snapshot?.sync?.stage || "Saved on this device"}
              </h2>
              {snapshot?.sync?.stage === "Queued" ? (
                <a
                  href={app + "/meetings/" + snapshot.sync.meeting}
                  target="_blank"
                  rel="noreferrer"
                >
                  View meeting ↗
                </a>
              ) : (
                <button
                  disabled={busy || snapshot?.uploading}
                  onClick={() => {
                    if (
                      confirm(
                        "Participants have agreed to storage and AI processing. Upload to the signed-in beta account?",
                      )
                    )
                      void run(() => call("retry", { consent: true }));
                  }}
                >
                  {snapshot?.uploading
                    ? "Uploading…"
                    : snapshot?.sync
                      ? "Retry upload"
                      : "Upload to dashboard"}
                </button>
              )}
            </section>
          )}
          {state.audioAvailable && !s.options.autoUpload && !snapshot?.sync && (
            <>
              <button
                disabled={busy || sent}
                onClick={() =>
                  tab?.url === app + "/meetings/new"
                    ? run(async () => {
                        await insert();
                        done(true);
                      })
                    : chrome.tabs.create({ url: app + "/meetings/new" })
                }
              >
                {sent
                  ? "Attached · review in Copilot"
                  : tab?.url === app + "/meetings/new"
                    ? "Attach audio to this form"
                    : "Open Copilot upload"}
              </button>
              <p>
                On the signed-in upload page, reopen this extension and attach
                audio. Review and approve processing in Copilot.
              </p>
            </>
          )}
          <DownloadPanel
            busy={busy}
            audioAvailable={state.audioAvailable}
            chatAvailable={!!state.chatCount}
            onDownloadAudio={() => run(() => download())}
            onExportChat={() => run(() => download(true))}
          />
          <button
            className="secondary"
            disabled={busy || snapshot?.uploading}
            onClick={() => {
              if (
                confirm("Delete local audio and chat? Download a copy first.")
              )
                void run(async () => {
                  await call("clear");
                  done(false);
                  change(initial);
                });
            }}
          >
            Delete local capture
          </button>
        </>
      )}
      <footer>
        Saved on this device until deleted ·{" "}
        <a href={app} target="_blank" rel="noreferrer">
          Dashboard ↗
        </a>
      </footer>
    </main>
  );
}
