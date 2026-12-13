"use client";
import { useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { Task, date, errorMessage } from "@/lib/models";
export default function TaskCard({
  task,
  onChange,
}: {
  task: Task;
  onChange: (task: Task) => void;
}) {
  const [editing, setEditing] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function change(path: string, method: string, body?: object) {
    setBusy(true);
    setError("");
    try {
      onChange(
        await api<Task>(path, {
          method,
          body: JSON.stringify({ ...body, expected_version: task.version }),
        }),
      );
      setEditing(false);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  const originalDue = task.due_at ? new Date(new Date(task.due_at).getTime() + 19800000).toISOString().slice(0,16) : "";
  return (
    <article className="panel task-card">
      <div className="section-heading">
        <Link href={"/meetings/" + task.meeting_id}>{task.meeting_title}</Link>
        <span className="pill">
          {task.needs_review
            ? "Review required"
            : task.status === "done"
              ? "Completed"
              : "Approved"}
        </span>
      </div>
      {task.evidence_stale && <p className="notice">Source transcript corrected. Review the evidence again; task history and completion are preserved.</p>}
      {task.suggested_update && <details><summary>Regenerated suggestion (not applied)</summary>
        <p>{task.suggested_update.text}</p><p className="muted">{task.suggested_update.owner_name || "Unassigned"} · {task.suggested_update.due_at || task.suggested_update.due_text || "No deadline"}</p>
        <p className="muted">Edit to apply changes, or review the evidence and approve the current task.</p></details>}
      {editing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const due = String(f.get("due") || "");
            void change("/tasks/" + task.id, "PATCH", {
              text: f.get("text"),
              owner_name: f.get("owner") || null,
              due_at: due === originalDue ? task.due_at : due ? new Date(due + ":00+05:30").toISOString() : null,
            });
          }}
          className="form-stack"
        >
          <label>
            Action
            <textarea
              name="text"
              defaultValue={task.text}
              required
              maxLength={5000}
            />
          </label>
          <div className="form-grid">
            <label>
              Owner
              <input
                name="owner"
                defaultValue={task.owner_name ?? ""}
                maxLength={200}
              />
            </label>
            <label>
              Deadline (IST)
              <input
                type="datetime-local"
                name="due"
                defaultValue={originalDue}
              />
            </label>
          </div>
          <p className="muted">
            Saving changes reopens this task and requires a fresh review.
          </p>
          <div className="actions">
            <button className="primary" disabled={busy}>
              Save changes
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              disabled={busy}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <h3>{task.text}</h3>
          <p className="muted">
            {task.owner_name || "Unassigned"} ·{" "}
            {task.due_at
              ? date(task.due_at) + " IST"
              : "No deadline" +
                (task.due_text ? " (" + task.due_text + ")" : "")}
          </p>
          <div className="actions">
            {task.evidence_segment_ids.map((id, i) => (
              <Link
                key={id}
                href={"/meetings/" + task.meeting_id + "#segment-" + id}
              >
                Evidence {i + 1}
              </Link>
            ))}
          </div>
          <div className="actions">
            <button onClick={() => setEditing(true)} disabled={busy}>
              Edit
            </button>
            {task.needs_review || task.evidence_stale ? (
              <button
                className="primary"
                disabled={busy}
                onClick={() => change("/tasks/" + task.id + "/approve", "POST")}
              >
                Approve action
              </button>
            ) : (
              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  change("/tasks/" + task.id, "PATCH", {
                    status: task.status === "done" ? "open" : "done",
                  })
                }
              >
                {task.status === "done" ? "Reopen" : "Mark completed"}
              </button>
            )}
          </div>
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </article>
  );
}
