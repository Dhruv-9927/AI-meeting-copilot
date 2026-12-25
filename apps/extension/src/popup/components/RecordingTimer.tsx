import { useEffect, useState } from "react";
import type { RecordingStatus } from "../../shared/types";
export default function RecordingTimer({
  startedAt,
  endedAt,
  status,
}: {
  startedAt: number | null;
  endedAt: number | null;
  status: RecordingStatus;
}) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    setNow(Date.now());
    if (status !== "recording" && status !== "stopping") return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [status, startedAt]);
  const n =
    startedAt === null
      ? 0
      : Math.max(0, Math.floor(((endedAt ?? now) - startedAt) / 1000));
  return (
    <section className="timer">
      <p>Capture duration</p>
      <strong>
        {" "}
        {[Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
          .map((x) => String(x).padStart(2, "0"))
          .join(":")}{" "}
      </strong>
      <p role="status">{status}</p>
    </section>
  );
}
