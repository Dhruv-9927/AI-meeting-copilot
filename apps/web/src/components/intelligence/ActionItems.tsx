import type {
    ActionItem,
    TranscriptSegment,
  } from "../../types/intelligence";
  
  import Evidence from "./Evidence";
  
  type Props = {
    items: ActionItem[];
    segments: TranscriptSegment[];
    onEvidenceClick: (id: string) => void;
  };
  
  export default function ActionItems({
    items,
    segments,
    onEvidenceClick,
  }: Props) {
    return (
      <section className="rounded-xl border p-5">
  
        <h2 className="text-xl font-semibold">
          Action Items
        </h2>
  
        <p className="mt-1 text-sm text-gray-500">
          Tasks identified from the meeting conversation.
        </p>
  
        {items.length === 0 && (
          <p className="mt-4 text-gray-500">
            No action items were identified.
          </p>
        )}
  
        <div className="mt-4 space-y-4">
  
          {items.map((item, index) => (
            <div
              key={index}
              className="rounded-lg border p-4"
            >
  
              <h3 className="font-semibold">
                {item.text}
              </h3>
  
              <div className="mt-3 flex flex-wrap gap-2">
  
                <span className="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-800">
                  Owner: {item.owner_name || "Unassigned"}
                </span>
  
                <span className="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-800">
                  Deadline: {item.due_text || "Not specified"}
                </span>
  
                {item.needs_review && (
                  <span className="rounded-full bg-amber-100 px-3 py-1 text-xs text-amber-800">
                    Needs review
                  </span>
                )}
  
              </div>
  
              {!item.owner_name && (
                <p className="mt-2 text-sm text-amber-600">
                  Task owner is missing.
                </p>
              )}
  
              {!item.due_text && (
                <p className="mt-2 text-sm text-amber-600">
                  Deadline is missing.
                </p>
              )}
  
              <Evidence
                ids={item.evidence_segment_ids}
                segments={segments}
                onEvidenceClick={onEvidenceClick}
              />
  
            </div>
          ))}
  
        </div>
  
      </section>
    );
  }