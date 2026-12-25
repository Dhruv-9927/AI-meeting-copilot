import type { CaptureOptions } from "../../shared/types";
export default function ConsentPanel({
  options,
  disabled,
  onChange,
}: {
  options: CaptureOptions;
  disabled: boolean;
  onChange: (options: CaptureOptions) => void;
}) {
  const fields = [
    ["tabAudio", "Meeting audio"],
    ["microphone", "My microphone"],
    ["chat", "Meeting text chat"],
    ["autoUpload", "Upload to my dashboard on stop"],
    [
      "consent",
      options.autoUpload
        ? "Participants consent to recording, speaker labels, storage and AI processing (including cloud fallback)."
        : "Participants consent to local recording and speaker labels.",
    ],
  ] as const;
  return (
    <section>
      <h2>Capture preferences</h2>
      <fieldset disabled={disabled}>
        {" "}
        {fields.map(([key, label]) => (
          <label key={key}>
            {label}
            <input
              type="checkbox"
              checked={!!options[key]}
              onChange={(e) =>
                onChange({
                  ...options,
                  consent: false,
                  [key]: e.target.checked,
                })
              }
            />
          </label>
        ))}{" "}
      </fieldset>
    </section>
  );
}
