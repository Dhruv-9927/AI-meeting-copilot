// Adapted from Vidhu's feat/task-management-ui; shared API task type and site styles.
import { Task } from "@/lib/models";
export default function TaskStats({tasks}: {tasks: Task[]}) {
  const stats = [["Total actions",tasks.length],["Open actions",tasks.filter(t => t.status === "open").length],
    ["Completed actions",tasks.filter(t => t.status === "done").length],
    ["Needs review",tasks.filter(t => t.needs_review || t.evidence_stale).length],
    ["Overdue actions",tasks.filter(t => t.status === "open" && t.due_at && new Date(t.due_at) < new Date()).length]];
  return <div className="stats-grid">{stats.map(([label,value]) => <div className="panel" key={label}>
    <p className="muted">{label}</p><strong>{value}</strong></div>)}</div>;
}
