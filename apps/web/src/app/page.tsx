"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { Meeting, Task, date, errorMessage } from "@/lib/models";
export default function Overview() {
  const [data, setData] = useState<{
    meetings: Meeting[];
    tasks: Task[];
  } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    Promise.all([api<Meeting[]>("/meetings"), api<Task[]>("/tasks")])
      .then(([meetings, tasks]) => {
        if (active) setData({ meetings, tasks });
      })
      .catch((e) => {
        if (active) setError(errorMessage(e));
      });
    return () => {
      active = false;
    };
  }, []);
  const open = data?.tasks.filter((t) => t.status === "open") ?? [];
  const overdue = open.filter(
    (t) => t.due_at && new Date(t.due_at) < new Date(),
  );
  const attention = open.filter(
    (t) => t.needs_review || !t.owner_name || !t.due_at || overdue.includes(t),
  );
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">YOUR WORKSPACE</p>
          <h1>Less meeting. More doing.</h1>
          <p className="muted">Turn the conversation into a clear next step.</p>
        </div>
        <Link className="primary" href="/meetings/new">
          New meeting
        </Link>
      </header>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {!data && !error && <p role="status">Loading your workspace…</p>}
      {data && (
        <>
          <div className="stats-grid">
            {[
              ["Meetings", data.meetings.length],
              ["Open actions", open.length],
              ["Needs review", data.tasks.filter((t) => t.needs_review).length],
              ["Overdue", overdue.length],
            ].map(([label, value]) => (
              <div className="panel stat" key={label}>
                <p className="muted">{label}</p>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          <div className="dashboard-grid">
            <section className="panel">
              <div className="section-heading">
                <h2>Recent conversations</h2>
                <Link href="/meetings">View all</Link>
              </div>
              {data.meetings.length ? (
                data.meetings.slice(0, 5).map((m) => (
                  <Link
                    className="list-row"
                    href={"/meetings/" + m.id}
                    key={m.id}
                  >
                    <div>
                      <strong>{m.title}</strong>
                      <p className="muted">
                        {date(m.meeting_at || m.created_at)} IST
                      </p>
                    </div>
                    <span className="pill">{m.status}</span>
                  </Link>
                ))
              ) : (
                <div className="empty">
                  <h3>Your first meeting starts here</h3>
                  <p>
                    Upload a recording, paste a transcript, or record your
                    microphone.
                  </p>
                  <Link href="/meetings/new">Add a meeting</Link>
                </div>
              )}
            </section>
            <section className="panel">
              <div className="section-heading">
                <h2>Needs attention</h2>
                <Link href="/tasks">Review tasks</Link>
              </div>
              {attention.slice(0, 5).map((t) => (
                <Link
                  className="list-row"
                  href={"/tasks?meeting=" + t.meeting_id}
                  key={t.id}
                >
                  <div>
                    <strong>{t.text}</strong>
                    <p className="muted">
                      {t.owner_name || "Unassigned"} ·{" "}
                      {t.due_at ? date(t.due_at) : "Missing deadline"}
                    </p>
                  </div>
                </Link>
              ))}
              {attention.length === 0 && (
                <p className="empty">
                  Nothing needs attention. New extracted commitments will appear
                  here for review.
                </p>
              )}
            </section>
          </div>
        </>
      )}
      <section className="panel accent-panel">
        <h2>Keep your team in the loop</h2>
        <p>
          Every processed meeting includes a written update you can review,
          copy, and share with people who could skip the call.
        </p>
        <Link href="/ask">Ask a question about your meetings</Link>
      </section>
    </div>
  );
}
