import { z } from "zod";

import {
  LIVE_MAX_CLIP_BYTES,
  LIVE_MAX_SESSION_BYTES,
  LIVE_MAX_SHOT_BYTES,
  LIVE_SHOT_TYPE,
  type LiveSession,
  liveSessionSchema,
} from "../../live/live-protocol";
import { failure, type RouteOutcome } from "../json-response";
import { readCappedBytes } from "../request-body";
import {
  type AudioClip,
  audioFormatOf,
} from "../voice/transcribers/audio-data-url";

const JSON_TYPE = "application/json";

const AUDIO_TYPE = /^audio\/(?<subtype>.+)$/;

type Body = Pick<Request | Response, "body" | "headers">;

function mediaType({ headers }: Body): string | undefined {
  return headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase();
}

export async function readLiveJson<T>(
  source: Body,
  schema: z.ZodType<T>
): Promise<RouteOutcome<T>> {
  if (mediaType(source) !== JSON_TYPE) {
    return failure(`Send ${JSON_TYPE}.`, 415);
  }
  const bytes = await readCappedBytes(source, LIVE_MAX_SESSION_BYTES);
  if (bytes === null) {
    return failure("The session is too large.", 413);
  }
  let body: unknown;
  try {
    body = JSON.parse(bytes.toString("utf-8"));
  } catch {
    return failure("The body is not valid JSON.", 400);
  }
  const parsed = schema.safeParse(body);
  return parsed.success
    ? { ok: true, value: parsed.data }
    : failure(`Invalid request: ${z.prettifyError(parsed.error)}`, 400);
}

/** The session sent to, or answered from, a path that names `id`. */
export async function readLiveSession(
  source: Body,
  id: string
): Promise<RouteOutcome<LiveSession>> {
  const read = await readLiveJson(source, liveSessionSchema);
  return read.ok && read.value.id !== id
    ? failure("The session is not the one its path names.", 400)
    : read;
}

function isJpeg(bytes: Uint8Array): boolean {
  return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

/** `bytes` once they are known to be a JPEG a live session may hold. */
export function liveShotBytes(bytes: Buffer): RouteOutcome<Buffer> {
  if (bytes.byteLength > LIVE_MAX_SHOT_BYTES) {
    return failure("The screenshot is too large.", 413);
  }
  return isJpeg(bytes)
    ? { ok: true, value: bytes }
    : failure("The screenshot is not a JPEG.", 415);
}

export async function readLiveClip(
  source: Body
): Promise<RouteOutcome<AudioClip>> {
  const type = AUDIO_TYPE.exec(mediaType(source) ?? "");
  const format = audioFormatOf(type?.groups?.subtype);
  if (format === null) {
    return failure("Send WebM, Ogg, MP4, MP3 or WAV audio.", 415);
  }
  const bytes = await readCappedBytes(source, LIVE_MAX_CLIP_BYTES);
  return bytes === null
    ? failure("The clip is too large.", 413)
    : { ok: true, value: { ...format, bytes } };
}

export async function readLiveShot(
  source: Body
): Promise<RouteOutcome<Buffer>> {
  if (mediaType(source) !== LIVE_SHOT_TYPE) {
    return failure(`Send ${LIVE_SHOT_TYPE}.`, 415);
  }
  const bytes = await readCappedBytes(source, LIVE_MAX_SHOT_BYTES);
  return bytes === null
    ? failure("The screenshot is too large.", 413)
    : liveShotBytes(bytes);
}
