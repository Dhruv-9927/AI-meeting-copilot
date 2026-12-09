import type {
    Decision,
    TranscriptSegment,
  } from "../../types/intelligence";
  
  import Evidence from "./Evidence";
  
  type Props = {
    decisions: Decision[];
    segments: TranscriptSegment[];
    onEvidenceClick: (id: string) => void;
  };
  
  export default function Decisions({
    decisions,
    segments,
    onEvidenceClick,
  }: Props) {
    return (
      <section className="rounded-xl border p-5">
  
        <h2 className="text-xl font-semibold">
          Key Decisions
        </h2>
  
        {decisions.length === 0 && (
          <p className="mt-3 text-gray-500">
            No confirmed decisions were identified.
          </p>
        )}
  
        <div className="mt-4 space-y-4">
  
          {decisions.map((decision, index) => (
            <div
              key={index}
              className="rounded-lg border-l-4 border-teal-600 bg-gray-50 p-4 text-gray-900"
            >
              <p className="font-medium">
                {decision.text}
              </p>
  
              <Evidence
                ids={decision.evidence_segment_ids}
                segments={segments}
                onEvidenceClick={onEvidenceClick}
              />
            </div>
          ))}
  
        </div>
  
      </section>
    );
  }