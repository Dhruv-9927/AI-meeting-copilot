import type {
  CaptureOptions,
  ChatMessage,
  RecordingState,
} from "./types";

export type ExtensionMessage =
  | {
      type: "GET_STATUS";
    }
  | {
      type: "START_RECORDING";
      options: CaptureOptions;
    }
  | {
      type: "STOP_RECORDING";
    }
  | {
      type: "DOWNLOAD_RECORDING";
    }
  | {
      type: "START_CHAT_CAPTURE";
      sessionId: string;
    }
  | {
      type: "STOP_CHAT_CAPTURE";
    }
  | {
      type: "CHAT_MESSAGE_RECEIVED";
      message: ChatMessage;
    }
  | {
      type: "GET_CHAT_MESSAGES";
    }
  | {
      type: "EXPORT_CHAT";
    }
  | {
      type: "STATUS_UPDATE";
      state: RecordingState;
    }
  | {
      type: "RECORDING_ERROR";
      error: string;
    };

export interface ExtensionResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}