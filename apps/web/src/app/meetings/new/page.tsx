"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { errorMessage, Segment } from "@/lib/models";
import LiveRecorder from "@/components/live-recorder";

export default function NewMeetingPage() {
  const [mode, setMode] = useState("upload"),
    [title, setTitle] = useState(""),
    [consent, setConsent] = useState(false),
    [file, setFile] = useState<File | null>(null),
    [transcript, setTranscript] = useState(""),
    [jsonSegments, setJsonSegments] = useState<Partial<Segment>[] | null>(null),
    [busy, setBusy] = useState(false),
    [active, setActive] = useState(false),
    [error, setError] = useState(""),
    [meetingAt, setMeetingAt] = useState(() =>
      new Date(Date.now() + 19800000).toISOString().slice(0, 16),
    );
  const [created, setCreated] = useState<{
      id: string;
      audio_path: string;
    } | null>(null),
    [uploaded, setUploaded] = useState(false);
  const router = useRouter();
  function switchMode(value: string) {
    setMode(value);
    setFile(null);
    setError("");
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || active) return;
    setBusy(true);
    setError("");
    try {
      const meeting_at = new Date(meetingAt + ":00+05:30").toISOString();
      if (mode === "transcript") {
        const segments =
          jsonSegments ||
          transcript
            .split(/\n+/)
            .map((text) => text.trim())
            .filter(Boolean)
            .map((text) => ({
              text,
              start_ms: 0,
              end_ms: 0,
              speaker_label: null,
              timestamp_verified: false,
            }));
        const result = await api<{ id: string }>("/transcripts", {
          method: "POST",
          body: JSON.stringify({
            title: title.trim(),
            consent,
            meeting_at,
            segments,
          }),
        });
        router.push("/meetings/" + result.id);
        return;
      }
      if (!file || !file.size || file.size > 25 * 1024 * 1024)
        throw new Error("Choose a nonempty recording up to 25 MB.");
      const extension = file.name.split(".").pop()?.toLowerCase();
      if (
        !extension ||
        !["mp3", "wav", "m4a", "webm", "mp4"].includes(extension)
      )
        throw new Error("Unsupported recording format.");
      const meeting =
        created ||
        (await api<{ id: string; audio_path: string }>("/meetings", {
          method: "POST",
          body: JSON.stringify({
            title: title.trim(),
            extension,
            consent,
            meeting_at,
          }),
        }));
      setCreated(meeting);
      if (!uploaded) {
        const result = await supabase.storage
          .from("meeting-audio")
          .upload(meeting.audio_path, file, {
            contentType: file.type || undefined,
            upsert: false,
          });
        if (result.error) throw result.error;
        setUploaded(true);
      }
      await api("/meetings/" + meeting.id + "/process", { method: "POST" });
      router.push("/meetings/" + meeting.id);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="page-stack narrow">
      <header>
        <p className="eyebrow">NEW CONVERSATION</p>
        <h1>Capture now. Act with clarity.</h1>
        <p className="muted">
          Bring your recording or transcript, or start with your microphone.
        </p>
      </header>
      <div className="tabs">
        {[
          ["upload", "Upload recording"],
          ["transcript", "Import transcript"],
          ["live", "Record live"],
        ].map(([value, label]) => (
          <button
            type="button"
            aria-pressed={mode === value}
            key={value}
            disabled={active || busy || !!created}
            onClick={() => switchMode(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="panel form-stack">
        <label>
          Meeting title
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            required
            disabled={busy || !!created}
            placeholder="Weekly product sync"
          />
        </label>
        <label>
          Meeting date and time (IST)
          <input
            type="datetime-local"
            value={meetingAt}
            onChange={(e) => setMeetingAt(e.target.value)}
            required
            disabled={active || busy || !!created}
          />
        </label>
        <label className="check-label">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            required
            disabled={active || busy || !!created}
          />
          <span>
            I have permission from the participants to record or upload this
            conversation and send it for storage and AI processing.
          </span>
        </label>
        {mode === "upload" && (
          <label className="upload-zone">
            Meeting audio or video
            <input
              type="file"
              accept=".mp3,.wav,.m4a,.webm,.mp4"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              disabled={busy || !!created}
            />
            <span className="muted">
              MP3, WAV, M4A, WebM or MP4 · up to 25 MB
            </span>
          </label>
        )}
        {mode === "transcript" && (
          <>
            <label>
              Import a text or timestamped JSON file
              <input
                type="file"
                accept=".txt,.json"
                disabled={busy}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  setError("");
                  try {
                    if (f.size > 300000)
                      throw new Error("Transcript file is too large.");
                    const text = await f.text();
                    if (f.name.endsWith(".json")) {
                      const data = JSON.parse(text);
                      if (!Array.isArray(data))
                        throw new Error(
                          "JSON must be an array of transcript segments.",
                        );
                      setJsonSegments(data);
                      setTranscript("");
                    } else {
                      setTranscript(text);
                      setJsonSegments(null);
                    }
                  } catch (e) {
                    setError(errorMessage(e));
                  }
                }}
              />
            </label>
            {jsonSegments ? (
              <div className="notice">
                {jsonSegments.length} timestamped segments selected.{" "}
                <button type="button" onClick={() => setJsonSegments(null)}>
                  Use plain text instead
                </button>
              </div>
            ) : (
              <label>
                Or paste the transcript
                <textarea
                  rows={10}
                  value={transcript}
                  maxLength={60000}
                  required
                  onChange={(e) => setTranscript(e.target.value)}
                  placeholder="One paragraph per speaker turn. Plain text is displayed without invented timestamps."
                />
              </label>
            )}
          </>
        )}
        {mode === "live" && (
          <LiveRecorder
            consent={consent}
            onActive={setActive}
            onRecording={(f, start) => {
              setFile(f);
              setMeetingAt(
                new Date(new Date(start).getTime() + 19800000)
                  .toISOString()
                  .slice(0, 16),
              );
            }}
          />
        )}
        {file && (
          <p className="muted">
            Selected: {file.name} · {(file.size / 1024 / 1024).toFixed(1)} MB
          </p>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {created && (
          <p className="notice">
            Meeting created. Retry continues this upload without creating
            another meeting.{" "}
            <a href={"/meetings/" + created.id}>Open meeting</a>
          </p>
        )}
        <button
          className="primary"
          disabled={
            busy ||
            active ||
            !consent ||
            !title.trim() ||
            (mode !== "transcript" && !file)
          }
        >
          {busy
            ? "Saving meeting…"
            : created
              ? "Retry processing"
              : "Save and process meeting"}
        </button>
      </form>
    </div>
  );
}
