"use client";

import type {
  TranscriptSegment,
} from "../../types/intelligence";

type Props = {
  ids: string[];
  segments: TranscriptSegment[];
  onEvidenceClick: (segmentId: string) => void;
};

function formatTime(ms: number) {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);

  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

export default function Evidence({
  ids,
  segments,
  onEvidenceClick,
}: Props) {
  const evidence = segments.filter(
    (segment) => ids.includes(segment.id)
  );

  if (evidence.length === 0) {
    return (
      <p className="mt-2 text-xs text-gray-500">
        Supporting transcript unavailable
      </p>
    );
  }

  return (
    <div className="mt-3 space-y-2">

      <p className="text-xs font-medium text-gray-500">
        Supporting evidence
      </p>

      {evidence.map((segment) => (
        <button
          key={segment.id}
          type="button"
          onClick={() => onEvidenceClick(segment.id)}
          className="block rounded-md bg-teal-50 px-3 py-2 text-left text-xs text-teal-800 hover:bg-teal-100"
        >
          {formatTime(segment.start_ms)}
          {" - "}
          {formatTime(segment.end_ms)}
        </button>
      ))}

    </div>
  );
}