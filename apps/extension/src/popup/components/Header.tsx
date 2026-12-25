import type { MeetingPlatform } from "../../shared/types";
export default function Header({
  platform,
  meetingTitle,
  mockMode,
}: {
  platform: MeetingPlatform;
  meetingTitle?: string;
  mockMode: boolean;
}) {
  const names = {
    "google-meet": "Google Meet",
    teams: "Microsoft Teams",
    zoom: "Zoom",
    unknown: "Browser tab",
  };
  return (
    <header>
      <h1>AI Meeting Copilot</h1>
      <p>Capture. Understand. Execute.</p>{" "}
      {mockMode && <p className="notice">Development mode - simulated data</p>}{" "}
      <section>
        <strong>{names[platform]}</strong>
        <p>{meetingTitle}</p>
      </section>{" "}
    </header>
  );
}
