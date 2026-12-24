import type {
  LiveCode,
  LiveListing,
  LivePairAnswer,
  LiveReceipt,
  LiveSession,
} from "../live/live-protocol";
import type {
  ErrorBody,
  RouteRelease,
  RouteStatus,
  SourceFile,
  VoiceAnalysisPreview,
  VoiceHistory,
  VoiceSession,
} from "../protocol";
import type { AgentSettings } from "../voice/analysis-wire";
import type { ApplyStatus } from "../voice/apply/apply-wire";
import type { FollowMode, VoiceFollow } from "../voice/follow-cards";
import type {
  VoiceTranscribers,
  VoiceStream,
  VoiceTranscript,
} from "../voice/transcription-wire";

export type RouteOutcome<T> =
  | { ok: true; value: T }
  | { error: string; ok: false; status: number };

const SAFE_HEADERS = {
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
};

type RouteBody =
  | AgentSettings
  | ApplyStatus
  | ErrorBody
  | FollowMode
  | LiveCode
  | LiveListing
  | LivePairAnswer
  | LiveReceipt
  | LiveSession
  | RouteRelease
  | RouteStatus
  | SourceFile
  | VoiceAnalysisPreview
  | VoiceFollow
  | VoiceHistory
  | VoiceTranscribers
  | VoiceSession
  | VoiceStream
  | VoiceTranscript;

export function jsonResponse(body: RouteBody, status = 200): Response {
  return Response.json(body, {
    headers: {
      ...SAFE_HEADERS,
      "content-type": "application/json; charset=utf-8",
    },
    status,
  });
}

export function imageResponse(
  bytes: Uint8Array<ArrayBuffer>,
  contentType: string
): Response {
  return new Response(bytes, {
    headers: { ...SAFE_HEADERS, "content-type": contentType },
  });
}

export function linesResponse(body: ReadableStream<Uint8Array>): Response {
  return new Response(body, {
    headers: {
      ...SAFE_HEADERS,
      "content-type": "application/x-ndjson; charset=utf-8",
    },
  });
}
export function errorResponse(error: string, status: number): Response {
  const body: ErrorBody = { error };
  return jsonResponse(body, status);
}

export function failure<T>(error: string, status: number): RouteOutcome<T> {
  return { error, ok: false, status };
}

export function outcomeResponse(outcome: RouteOutcome<RouteBody>): Response {
  return outcome.ok
    ? jsonResponse(outcome.value)
    : errorResponse(outcome.error, outcome.status);
}
