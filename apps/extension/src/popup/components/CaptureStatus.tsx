import type { RecordingState } from "../../shared/types";
export default function CaptureStatus({ state }: { state: RecordingState }) {
  return (
    <section>
      <h2>Capture status</h2>{" "}
      {(
        [
          ["Meeting audio", state.tabAudioActive],
          ["Microphone", state.microphoneActive],
          ["Meeting chat", state.chatActive],
        ] as const
      ).map(([label, active]) => (
        <label key={label}>
          {label}
          <span>{active ? "Active" : "Inactive"}</span>
        </label>
      ))}{" "}
    </section>
  );
}
