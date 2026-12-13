"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import { Task, errorMessage } from "@/lib/models";

import TaskCard from "@/components/tasks/TaskCard";
import TaskFilters from "@/components/tasks/TaskFilters";
import TaskStats from "@/components/tasks/TaskStats";

export default function TasksPage() {
  const meeting = useSearchParams().get("meeting");
  const [tasks, setTasks] = useState<Task[] | null>(null),
    [filter, setFilter] = useState("all"),
    [search, setSearch] = useState(""),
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
      [t.text, t.owner_name, t.meeting_title].join(" ").toLowerCase().includes(search.trim().toLowerCase()) && (
      filter === "all" ||
      (filter === "open" && t.status === "open") ||
      (filter === "review" && (t.needs_review || t.evidence_stale)) ||
      (filter === "unassigned" && !t.owner_name) ||
      (filter === "missing" && !t.due_at) ||
      (filter === "done" && t.status === "done") ||
      (filter === "overdue" &&
        t.status === "open" &&
        t.due_at &&
        new Date(t.due_at) < new Date())),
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
      {tasks && <TaskStats tasks={tasks}/>}
      <TaskFilters search={search} filter={filter} onSearchChange={setSearch} onFilterChange={setFilter}/>
      {meeting && <Link href="/tasks">Show all meetings</Link>}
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
