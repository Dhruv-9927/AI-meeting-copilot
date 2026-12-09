import type {
    OpenQuestion,
    TranscriptSegment,
  } from "../../types/intelligence";
  
  import Evidence from "./Evidence";
  
  type Props = {
    questions: OpenQuestion[];
    segments: TranscriptSegment[];
    onEvidenceClick: (id: string) => void;
  };
  
  export default function OpenQuestions({
    questions,
    segments,
    onEvidenceClick,
  }: Props) {
    return (
      <section className="rounded-xl border p-5">
  
        <h2 className="text-xl font-semibold">
          Unresolved Questions
        </h2>
  
        {questions.length === 0 && (
          <p className="mt-3 text-gray-500">
            No unresolved questions were identified.
          </p>
        )}
  
        <div className="mt-4 space-y-3">
  
          {questions.map((question, index) => (
            <div
              key={index}
              className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-gray-900"
            >
  
              <p className="font-medium">
                {question.text}
              </p>
  
              <Evidence
                ids={question.evidence_segment_ids}
                segments={segments}
                onEvidenceClick={onEvidenceClick}
              />
  
            </div>
          ))}
  
        </div>
  
      </section>
    );
  }