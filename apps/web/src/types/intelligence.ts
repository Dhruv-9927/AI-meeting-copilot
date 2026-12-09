export type EvidenceItem = {
    evidence_segment_ids: string[];
  };
  
  export type Decision = EvidenceItem & {
    text: string;
  };
  
  export type ActionItem = EvidenceItem & {
    text: string;
    owner_name: string | null;
    due_text: string | null;
    needs_review: boolean;
  };
  
  export type OpenQuestion = EvidenceItem & {
    text: string;
  };
  
  export type MeetingIntelligence = {
    summary: string;
    minutes: string[];
    decisions: Decision[];
    action_items: ActionItem[];
    open_questions: OpenQuestion[];
    async_update: string;
  };
  
  export type IntelligenceStatus =
    | "pending"
    | "processing"
    | "ready"
    | "failed";
  
  export type IntelligenceResponse = {
    status: IntelligenceStatus;
    intelligence: MeetingIntelligence | null;
  };
  
  export type TranscriptSegment = {
    id: string;
    start_ms: number;
    end_ms: number;
    text: string;
    speaker_label: string | null;
  };