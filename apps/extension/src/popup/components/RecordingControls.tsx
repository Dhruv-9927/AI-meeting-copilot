import type { RecordingStatus } from "../../shared/types";
export default function RecordingControls({
  status,
  canStart,
  busy,
  onStart,
  onStop,
}: {
  status: RecordingStatus;
  canStart: boolean;
  busy: boolean;
  onStart: () => void;
  onStop: () => void;
}) {
  if (status === "starting" || status === "stopping")
    return (
      <button disabled>
        {status === "starting" ? "Preparing capture…" : "Finishing capture…"}
      </button>
    );
  if (status === "recording")
    return (
      <button className="stop" disabled={busy} onClick={onStop}>
        Stop capture
      </button>
    );
  return (
    <button disabled={!canStart || busy} onClick={onStart}>
      Start capture
    </button>
  );
}
