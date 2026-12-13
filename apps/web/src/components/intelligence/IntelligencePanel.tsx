"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { Segment, time, download, errorMessage } from "@/lib/models";
type Evidence = { text: string; evidence_segment_ids: string[] };
type Intelligence = {
  summary: string;
  minutes: string[];
  decisions: Evidence[];
  action_items: (Evidence & {
    owner_name: string | null;
    due_text: string | null;
  })[];
  open_questions: Evidence[];
  async_update: string;
};
type Result = { status: string; intelligence: Intelligence | null; is_stale?: boolean; failure_category?: string; reconciliation_suggestions?: {text: string}[] };
export default function IntelligencePanel({
  meetingId,
  segments,
  onEvidenceClick,
}: {
  meetingId: string;
  segments: Segment[];
  onEvidenceClick: (id: string) => void;
}) {
  const [data, setData] = useState<Result | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [refresh, setRefresh] = useState(0),
    [notice, setNotice] = useState("");
  const path = "/meetings/" + meetingId + "/intelligence";
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const result = await api<Result>(path);
        if (!active) return;
        setData(result);
        if (["pending", "processing"].includes(result.status))
          timer = setTimeout(load, 5000);
      } catch (e) {
        if (active) setError(errorMessage(e));
      }
    }
    void load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [path, refresh]);
  async function generate() {
    setBusy(true);
    setError("");
    try {
      await api(path, { method: "POST" });
      setRefresh((v) => v + 1);
      setNotice("Queued for processing.");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  function evidence(ids: string[]) {
    return (
      <div className="actions">
        {ids.map((id) => {
          const s = segments.find((x) => x.id === id);
          return s ? (
            <button
              className="evidence-link"
              key={id}
              onClick={() => onEvidenceClick(id)}
            >
              {s.timestamp_verified === false
                ? "Source excerpt"
                : time(s.start_ms)}
            </button>
          ) : null;
        })}
      </div>
    );
  }
  const result = data?.intelligence;
  return (
    <section className="panel page-stack">
      <div className="section-heading">
        <h2>Meeting intelligence</h2>
        <span className="pill">{data?.status || "Loading"}</span>
      </div>
      {data?.is_stale && <p className="notice">Transcript corrected. Previous intelligence is stale; task history is preserved.</p>}
      {!!data?.reconciliation_suggestions?.length && <details><summary>Unresolved task matches</summary>
        <p>These suggestions overlap existing tasks. Review the existing actions before adding work.</p>
        {data.reconciliation_suggestions.map((t,i) => <p key={i}>{t.text}</p>)}
      </details>}
      {data?.failure_category === "temporary" && <p className="notice">The provider is temporarily unavailable. Bounded retries are scheduled; exhausted jobs can be retried after the cooldown.</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="notice">
          {notice}
        </p>
      )}
      {data?.status === "processing" && (
        <p>Reading the conversation and extracting commitments…</p>
      )}
      {(data?.status === "pending" || data?.status === "failed") && (
        <div>
          <p className="muted">
            {data.status === "failed"
              ? "Extraction failed. Check provider configuration or retry."
              : "Waiting for the intelligence worker. You can request processing if it has not been queued."}
          </p>
          <button className="primary" disabled={busy} onClick={generate}>
            {busy
              ? "Requesting…"
              : data.status === "failed"
                ? "Retry extraction"
                : "Generate intelligence"}
          </button>
        </div>
      )}
      {result && data?.status === "ready" && (
        <>
          <div className="summary-block">
            <p className="eyebrow">THE ESSENTIALS</p>
            <p>{result.summary}</p>
          </div>
          <div className="dashboard-grid">
            <section>
              <h3>Decisions</h3>
              {result.decisions.length ? (
                result.decisions.map((d, i) => (
                  <div className="intelligence-item" key={i}>
                    <p>{d.text}</p>
                    {evidence(d.evidence_segment_ids)}
                  </div>
                ))
              ) : (
                <p className="muted">No confirmed decisions found.</p>
              )}
            </section>
            <section>
              <h3>Open questions</h3>
              {result.open_questions.length ? (
                result.open_questions.map((q, i) => (
                  <div className="intelligence-item" key={i}>
                    <p>{q.text}</p>
                    {evidence(q.evidence_segment_ids)}
                  </div>
                ))
              ) : (
                <p className="muted">No unresolved questions found.</p>
              )}
            </section>
          </div>
          <section>
            <h3>Meeting minutes</h3>
            <ul className="minutes">
              {result.minutes.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          </section>
          <section>
            <h3>{result.action_items.length} extracted actions</h3>
            <p className="muted">
              Review evidence, fill missing owners and deadlines, and approve
              actions before marking them complete.
            </p>
            <Link className="primary" href={"/tasks?meeting=" + meetingId}>
              Review action items
            </Link>
          </section>
          <section className="async-update">
            <p className="eyebrow">REPLACE THE NEXT STATUS CALL</p>
            <h3>Written team update</h3>
            <p className="whitespace-pre-wrap">{result.async_update}</p>
            <div className="actions">
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(result.async_update);
                    setNotice("Update copied.");
                  } catch {
                    setError("Copy unavailable. Download the update instead.");
                  }
                }}
              >
                Copy update
              </button>
              <button
                onClick={() =>
                  download("meeting-update.txt", result.async_update)
                }
              >
                Download update
              </button>
              <button
                onClick={() =>
                  download(
                    "follow-up-email.txt",
                    "Subject: Meeting follow-up\n\n" +
                      result.async_update +
                      "\n\nPlease review and confirm your next steps.",
                  )
                }
              >
                Download email draft
              </button>
            </div>
            <p className="muted">
              Review before sharing. Nothing is sent automatically.
            </p>
          </section>
        </>
      )}
    </section>
  );
}
