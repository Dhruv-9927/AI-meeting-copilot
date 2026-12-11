"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import { Task, date, errorMessage } from "@/lib/models";

function TaskCard({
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
          body: body ? JSON.stringify(body) : undefined,
        }),
      );
      setEditing(false);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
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
      {editing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const due = String(f.get("due") || "");
            void change("/tasks/" + task.id, "PATCH", {
              text: f.get("text"),
              owner_name: f.get("owner") || null,
              due_at: due ? new Date(due + ":00+05:30").toISOString() : null,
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
                defaultValue={
                  task.due_at
                    ? new Date(new Date(task.due_at).getTime() + 19800000)
                        .toISOString()
                        .slice(0, 16)
                    : ""
                }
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
            {task.needs_review ? (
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
export default function TasksPage() {
  const meeting = useSearchParams().get("meeting");
  const [tasks, setTasks] = useState<Task[] | null>(null),
    [filter, setFilter] = useState("all"),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api<Task[]>(meeting ? "/meetings/" + meeting + "/tasks" : "/tasks")
      .then((t) => {
        if (active) setTasks(t);
      })
      .catch((e) => {
        if (active) setError(errorMessage(e));
      });
    return () => {
      active = false;
    };
  }, [meeting]);
  const shown = tasks?.filter(
    (t) =>
      filter === "all" ||
      (filter === "review" && t.needs_review) ||
      (filter === "unassigned" && !t.owner_name) ||
      (filter === "missing" && !t.due_at) ||
      (filter === "done" && t.status === "done") ||
      (filter === "overdue" &&
        t.status === "open" &&
        t.due_at &&
        new Date(t.due_at) < new Date()),
  );
  return (
    <div className="page-stack">
      <header>
        <p className="eyebrow">EXECUTION</p>
        <h1>Actions that move work forward</h1>
        <p className="muted">
          Check the evidence, confirm the owner, and close the loop.
        </p>
      </header>
      <div className="actions">
        <label>
          Show{" "}
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            {[
              ["all", "All actions"],
              ["review", "Needs review"],
              ["unassigned", "Unassigned"],
              ["missing", "Missing deadline"],
              ["overdue", "Overdue"],
              ["done", "Completed"],
            ].map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {meeting && <Link href="/tasks">Show all meetings</Link>}
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {!tasks && !error && <p>Loading actions…</p>}
      {shown?.map((t) => (
        <TaskCard
          key={t.id}
          task={t}
          onChange={(updated) =>
            setTasks((old) =>
              old!.map((item) => (item.id === updated.id ? updated : item)),
            )
          }
        />
      ))}
      {shown?.length === 0 && (
        <div className="panel empty">
          <h2>No actions in this view</h2>
          <p>
            Process a meeting to extract commitments, or choose another filter.
          </p>
          <Link href="/meetings">Browse meetings</Link>
        </div>
      )}
    </div>
  );
}
