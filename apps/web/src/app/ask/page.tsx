"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { Meeting, Segment, time, errorMessage } from "@/lib/models";
type Answer = {
  claims: {
    text: string;
    sources: (Segment & { meeting_id: string; title: string })[];
  }[];
  insufficient_evidence: boolean;
  searched_segments: number;
};
export default function AskAI() {
  const [meetings, setMeetings] = useState<Meeting[]>([]),
    [meeting, setMeeting] = useState(""),
    [question, setQuestion] = useState(""),
    [answer, setAnswer] = useState<Answer | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    api<Meeting[]>("/meetings")
      .then(setMeetings)
      .catch((e) => setError(errorMessage(e)));
  }, []);
  return (
    <div className="page-stack narrow">
      <header>
        <p className="eyebrow">MEETING MEMORY</p>
        <h1>The context, without the call.</h1>
        <p className="muted">
          Ask about decisions and commitments. Follow every answer back to the
          conversation.
        </p>
      </header>
      <form
        className="panel form-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          setAnswer(null);
          try {
            setAnswer(
              await api<Answer>("/ask", {
                method: "POST",
                body: JSON.stringify({ question, meeting_id: meeting || null }),
              }),
            );
          } catch (e) {
            setError(errorMessage(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Search in
          <select value={meeting} onChange={(e) => setMeeting(e.target.value)}>
            <option value="">All my meetings</option>
            {meetings
              .filter((m) => m.status === "ready")
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
          </select>
        </label>
        <label>
          Your question
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="What did we decide about the launch?"
            minLength={3}
            maxLength={1000}
            required
            rows={3}
          />
        </label>
        <button className="primary" disabled={busy}>
          {busy ? "Checking the transcripts…" : "Ask your meetings"}
        </button>
        <p className="muted">
          Search matches transcript keywords. Select a meeting for broad
          questions, or include a project or person’s name.
        </p>
      </form>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {answer && (
        <section className="panel page-stack" aria-live="polite">
          <p className="muted">Citations identify transcript excerpts. AI checks may miss unsupported claims or contradictions; inspect the sources before acting.</p>
          <h2>
            {answer.insufficient_evidence
              ? "Not enough evidence"
              : "From your conversations"}
          </h2>
          {answer.insufficient_evidence ? (
            <p>
              I couldn’t find enough supporting transcript evidence. Try a more
              specific term or select one meeting.
            </p>
          ) : (
            answer.claims.map((claim, i) => (
              <article key={i}>
                <p>{claim.text}</p>
                <div className="source-list">
                  {claim.sources.map((s) => (
                    <Link
                      key={s.id}
                      href={"/meetings/" + s.meeting_id + "#segment-" + s.id}
                    >
                      <strong>
                        {s.title} ·{" "}
                        {s.timestamp_verified === false
                          ? "Untimed excerpt"
                          : time(s.start_ms)}
                      </strong>
                      <blockquote>{s.text}</blockquote>
                    </Link>
                  ))}
                </div>
              </article>
            ))
          )}
          <p className="muted">
            Based on {answer.searched_segments} retrieved excerpts. Verify
            important details against the source.
          </p>
        </section>
      )}
    </div>
  );
}
