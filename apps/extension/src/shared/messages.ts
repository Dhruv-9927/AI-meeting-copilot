import type { RecordingState, ChatMessage, MeetingPlatform } from "./types";
export const app =
  "https://ai-meeting-copilot-l9on-1k44cdsag-booriboori1001-3961s-projects.vercel.app";
export function platform(url = ""): MeetingPlatform {
  const h = new URL(url || "about:blank").hostname;
  if (h === "meet.google.com") return "google-meet";
  if (
    ["teams.microsoft.com", "teams.live.com", "teams.cloud.microsoft"].includes(
      h,
    )
  )
    return "teams";
  if (/(^|\.)zoom\.us$/.test(h)) return "zoom";
  return "unknown";
}
export type Snapshot = {
  state: RecordingState;
  messages: ChatMessage[];
  parts: number;
  sync?: import("../background/upload").Sync;
  uploading?: boolean;
  captions?: number;
};
const db = new Promise<IDBDatabase>((resolve, reject) => {
  const r = indexedDB.open("copilot", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("capture");
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});
export async function store<T>(fn: (s: IDBObjectStore) => IDBRequest<T>) {
  const tx = (await db).transaction("capture", "readwrite");
  return new Promise<T>((resolve, reject) => {
    const req = fn(tx.objectStore("capture"));
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () =>
      reject(new Error("Local storage failed. Check disk space."));
  });
}
export const read = (): Promise<Snapshot | undefined> =>
  store((s) => s.get("state"));
export async function audio() {
  const parts = (await store((s) =>
    s.getAll(IDBKeyRange.lowerBound(0)),
  )) as unknown[];
  return new Blob(parts.filter((p) => p instanceof Blob) as Blob[], {
    type: "audio/webm",
  });
}
