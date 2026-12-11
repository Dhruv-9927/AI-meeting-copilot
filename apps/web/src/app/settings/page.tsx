"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { api, checkBackendHealth } from "@/lib/api";
import { Meeting, download, errorMessage } from "@/lib/models";
export default function Settings() {
  const [email, setEmail] = useState(""),
    [status, setStatus] = useState("Not checked"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    supabase.auth
      .getUser()
      .then(({ data }) => setEmail(data.user?.email || ""));
  }, []);
  return (
    <div className="page-stack narrow">
      <header>
        <p className="eyebrow">YOUR WORKSPACE</p>
        <h1>Privacy & settings</h1>
        <p className="muted">Your conversations belong to you.</p>
      </header>
      <section className="panel page-stack">
        <h2>Account</h2>
        <p>{email || "Signed in"}</p>
        <p className="muted">
          Dates and task deadlines are displayed in India Standard Time
          (Asia/Kolkata).
        </p>
        <h3>Connection</h3>
        <p role="status">{status}</p>
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await checkBackendHealth();
              setStatus("Backend is reachable.");
            } catch (e) {
              setStatus(errorMessage(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          Check backend connection
        </button>
      </section>
      <section className="panel page-stack">
        <h2>Your data</h2>
        <p>
          Recordings are kept in private storage. Access is limited to your
          account. Recording previews are processed by Groq; summaries and
          answers are processed by Google Gemini.
        </p>
        <p>
          Meetings remain stored until you delete them. Open a meeting to export
          its transcript, tasks and AI output, or permanently delete the meeting
          and recording.
        </p>
        <Link href="/meetings">Manage and delete meetings</Link>
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              const meetings = await api<Meeting[]>("/meetings");
              const data = [];
              for (const m of meetings)
                data.push(await api("/meetings/" + m.id + "/export"));
              download(
                "meeting-copilot-export.json",
                JSON.stringify(data, null, 2),
                "application/json",
              );
            } catch (e) {
              setError(errorMessage(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Working…" : "Export all meeting data"}
        </button>
        <p className="muted">
          JSON exports include transcripts and tasks, not the audio files.
          Provider retention policies apply separately.
        </p>
      </section>
      <section className="panel page-stack">
        <h2>Current limitations</h2>
        <ul className="minutes">
          <li>
            Speaker names can be corrected manually; automatic diarization is
            not enabled.
          </li>
          <li>
            Live recording captures the microphone only and shows provisional
            results.
          </li>
          <li>
            Search uses transcript keywords. Citation links establish source
            identity, not guaranteed factual correctness.
          </li>
          <li>
            Indian English and Hinglish accuracy has not yet been benchmarked on
            real recordings.
          </li>
          <li>
            Shared team roles, external integrations and automatic notifications
            are not included.
          </li>
        </ul>
      </section>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  );
}
