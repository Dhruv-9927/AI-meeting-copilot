export type MeetingPlatform = "google-meet" | "teams" | "zoom" | "unknown";

export type RecordingStatus =
  "idle" | "starting" | "recording" | "stopping" | "completed" | "error";

export interface CaptureOptions {
  tabAudio: boolean;
  microphone: boolean;
  chat: boolean;
  consent: boolean;
  autoUpload?: boolean;
}

export interface ChatMessage {
  id: string;
  sessionId: string;
  platform: MeetingPlatform;
  sender: string | null;
  text: string;
  timestamp: string | null;
  capturedAt: string;
  links: string[];
}

export interface RecordingSession {
  id: string;
  tabId: number;
  owner?: string;
  platform: MeetingPlatform;
  title: string;
  startedAt: number;
  endedAt: number | null;
  options: CaptureOptions;
}

export interface RecordingState {
  status: RecordingStatus;
  session: RecordingSession | null;
  tabAudioActive: boolean;
  microphoneActive: boolean;
  chatActive: boolean;
  chatCount: number;
  audioAvailable: boolean;
  error: string | null;
}

export const INITIAL_RECORDING_STATE: RecordingState = {
  status: "idle",
  session: null,
  tabAudioActive: false,
  microphoneActive: false,
  chatActive: false,
  chatCount: 0,
  audioAvailable: false,
  error: null,
};
