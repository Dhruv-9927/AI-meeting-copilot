"use client";

import type {
  MeetingIntelligence as IntelligenceData,
  TranscriptSegment,
} from "../../types/intelligence";

import Summary from "./Summary";
import Decisions from "./Decisions";
import ActionItems from "./ActionItems";
import OpenQuestions from "./OpenQuestions";

type Props = {
  data: IntelligenceData;
  segments: TranscriptSegment[];
  onEvidenceClick: (id: string) => void;
};

export default function MeetingIntelligence({
  data,
  segments,
  onEvidenceClick,
}: Props) {
  return (
    <div className="mt-8 space-y-5">

      <div>

        <h2 className="text-2xl font-bold">
          Meeting Intelligence
        </h2>

        <p className="mt-1 text-sm text-gray-500">
          AI-generated insights. Verify important details
          against the original transcript.
        </p>

      </div>

      <Summary
        summary={data.summary}
        minutes={data.minutes}
        asyncUpdate={data.async_update}
      />

      <Decisions
        decisions={data.decisions}
        segments={segments}
        onEvidenceClick={onEvidenceClick}
      />

      <ActionItems
        items={data.action_items}
        segments={segments}
        onEvidenceClick={onEvidenceClick}
      />

      <OpenQuestions
        questions={data.open_questions}
        segments={segments}
        onEvidenceClick={onEvidenceClick}
      />

    </div>
  );
}