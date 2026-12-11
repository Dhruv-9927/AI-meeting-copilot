"use client";
import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import {
  Meeting,
  Segment,
  time,
  date,
  download,
  errorMessage,
} from "@/lib/models";
import IntelligencePanel from "@/components/intelligence/IntelligencePanel";
export default function MeetingDetails() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [meeting, setMeeting] = useState<Meeting | null>(null),
    [segments, setSegments] = useState<Segment[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [refresh, setRefresh] = useState(0),
    [editing, setEditing] = useState<string | null>(null),
    [audioUrl, setAudioUrl] = useState("");
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const [m, s] = await Promise.all([
          api<Meeting>("/meetings/" + id),
          api<Segment[]>("/meetings/" + id + "/segments"),
        ]);
        if (!active) return;
        setMeeting(m);
        setSegments(s);
        setError("");
        if (["uploaded", "processing"].includes(m.status))
          timer = setTimeout(load, 4000);
        if (location.hash)
          setTimeout(
            () =>
              document
                .getElementById(location.hash.slice(1))
                ?.scrollIntoView({ block: "center" }),
            100,
          );
      } catch (e) {
        if (active) setError(errorMessage(e));
      }
    }
    void load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [id, refresh]);
  async function action(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function play(ms = 0) {
    await action(async () => {
      const result = await api<{ url: string }>("/meetings/" + id + "/audio");
      setAudioUrl(result.url);
      setTimeout(() => {
        if (audio.current) {
          audio.current.currentTime = ms / 1000;
          audio.current.play().catch(() => {});
        }
      }, 100);
    });
  }
  function evidence(sid: string) {
    document
      .getElementById("segment-" + sid)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  return (
    <div className="page-stack">
      <Link href="/meetings">All meetings</Link>
      {error && (
        <p className="error" role="alert">
          {error}{" "}
          <button onClick={() => setRefresh((v) => v + 1)}>Refresh</button>
        </p>
      )}
      {!meeting && !error && <p>Loading conversation…</p>}
      {meeting && (
        <>
          <header className="page-heading">
            <div>
              <p className="eyebrow">CONVERSATION</p>
              <h1>{meeting.title}</h1>
              <p className="muted">
                {date(meeting.meeting_at || meeting.created_at)} IST ·{" "}
                <span className="pill">{meeting.status}</span>
              </p>
            </div>
            <Link className="primary" href={"/tasks?meeting=" + id}>
              Review actions
            </Link>
          </header>
          <div className="actions">
            <button
              disabled={busy}
              onClick={() =>
                action(async () => {
                  const data = await api("/meetings/" + id + "/export");
                  download(
                    "meeting-" + id + ".json",
                    JSON.stringify(data, null, 2),
                    "application/json",
                  );
                })
              }
            >
              Export meeting
            </button>
            {meeting.audio_path && (
              <button disabled={busy} onClick={() => play()}>
                Play recording
              </button>
            )}
            <button
              className="danger-outline"
              disabled={busy}
              onClick={() => {
                if (
                  confirm(
                    "Delete this meeting, recording, transcript and all tasks permanently?",
                  )
                )
                  void action(async () => {
                    await api("/meetings/" + id, { method: "DELETE" });
                    router.push("/meetings");
                  });
              }}
            >
              Delete meeting
            </button>
          </div>
          {audioUrl && (
            <audio
              ref={audio}
              src={audioUrl}
              controls
              className="w-full"
              onError={() =>
                setError(
                  "Playback link expired or recording unavailable. Click Play recording to refresh it.",
                )
              }
            />
          )}
          {["uploaded", "processing"].includes(meeting.status) && (
            <p className="notice" role="status">
              Your recording is being processed. This page refreshes
              automatically.
            </p>
          )}
          {["failed", "recording"].includes(meeting.status) && (
            <div className="notice">
              <p>
                {meeting.status === "failed"
                  ? "Processing failed. You can retry the saved recording."
                  : "Upload has not finished. If the recording was uploaded, retry processing."}
              </p>
              <button
                disabled={busy}
                onClick={() =>
                  action(async () => {
                    await api("/meetings/" + id + "/process", {
                      method: "POST",
                    });
                    setRefresh((v) => v + 1);
                  })
                }
              >
                Retry processing
              </button>
            </div>
          )}
          {meeting.status === "ready" && (
            <IntelligencePanel
              key={id + "-" + refresh}
              meetingId={id}
              segments={segments}
              onEvidenceClick={evidence}
            />
          )}
          <section className="page-stack">
            <div className="section-heading">
              <h2>Original conversation</h2>
              <span className="muted">{segments.length} excerpts</span>
            </div>
            <p className="muted">
              Correct transcript text and speaker names here. Automatic speaker
              identification is not enabled.
            </p>
            {segments.length === 0 && (
              <div className="panel empty">No transcript excerpts yet.</div>
            )}
            {segments.map((s) => (
              <article
                className="panel transcript-segment"
                id={"segment-" + s.id}
                key={s.id}
              >
                <div className="section-heading">
                  <div>
                    <span className="pill">
                      {s.speaker_label || "Unknown speaker"}
                    </span>{" "}
                    <span className="muted">
                      {s.timestamp_verified === false
                        ? "Untimed excerpt"
                        : time(s.start_ms) + " – " + time(s.end_ms)}
                      {s.edited ? " · Edited" : ""}
                    </span>
                  </div>
                  <div className="actions">
                    {meeting.audio_path && s.timestamp_verified !== false && (
                      <button disabled={busy} onClick={() => play(s.start_ms)}>
                        Listen
                      </button>
                    )}
                    <button
                      onClick={() => setEditing(editing === s.id ? null : s.id)}
                      disabled={busy}
                    >
                      {editing === s.id ? "Cancel" : "Edit"}
                    </button>
                  </div>
                </div>
                {editing === s.id ? (
                  <form
                    className="form-stack"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (
                        !confirm(
                          "Saving a transcript correction removes the existing AI summary and ALL extracted tasks, including reviewed tasks. Export first if you need a record. Continue?",
                        )
                      )
                        return;
                      const form = new FormData(e.currentTarget);
                      void action(async () => {
                        await api("/meetings/" + id + "/segments/" + s.id, {
                          method: "PATCH",
                          body: JSON.stringify({
                            text: form.get("text"),
                            speaker_label: form.get("speaker") || null,
                            expected_text: s.text,
                            expected_speaker: s.speaker_label,
                          }),
                        });
                        setEditing(null);
                        setRefresh((v) => v + 1);
                      });
                    }}
                  >
                    <label>
                      Speaker
                      <input
                        name="speaker"
                        defaultValue={s.speaker_label || ""}
                        maxLength={200}
                      />
                    </label>
                    <label>
                      Transcript
                      <textarea
                        aria-label="Transcript"
                        name="text"
                        defaultValue={s.text}
                        maxLength={10000}
                        required
                        rows={4}
                      />
                    </label>
                    <p className="notice">
                      Saving clears old summaries and all extracted tasks so
                      they can be regenerated from the corrected transcript.
                    </p>
                    <button className="primary" disabled={busy}>
                      Save correction
                    </button>
                  </form>
                ) : (
                  <p className="transcript-text">{s.text}</p>
                )}
              </article>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
