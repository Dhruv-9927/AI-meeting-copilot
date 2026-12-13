export type Meeting = {
  id: string;
  title: string;
  status: string;
  created_at: string;
  meeting_at: string;
  source: string;
  audio_path?: string | null;
};
export type Segment = {
  sequence_index?: number;
  id: string;
  start_ms: number;
  end_ms: number;
  text: string;
  speaker_label: string | null;
  timestamp_verified?: boolean;
  edited?: boolean;
};
export type Task = {
  version?: number;
  id: string;
  meeting_id: string;
  meeting_title: string;
  text: string;
  owner_name: string | null;
  due_text: string | null;
  due_at: string | null;
  status: "open" | "done";
  needs_review: boolean;
  evidence_stale?: boolean;
  suggested_update?: {text: string; owner_name?: string | null; due_at?: string | null; due_text?: string | null} | null;
  evidence_segment_ids: string[];
};
export function time(ms: number) {
  const s = Math.floor(ms / 1000);
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}
export function date(value: string) {
  return new Date(value).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  });
}
export function errorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";
}
export function download(
  name: string,
  text: string | Blob,
  type = "text/plain",
) {
  const url = URL.createObjectURL(
    text instanceof Blob ? text : new Blob([text], { type }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
