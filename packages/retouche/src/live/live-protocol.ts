import { z } from "zod";

import { voiceIdSchema, voiceSessionSchema } from "../protocol";
import { stampSchema } from "../stamp/stamp";

// What a production page hands over: to a file, to `retouche listen` on the same computer, or to
// the app's own route. The three receive the same shapes, and none of them trusts the sender.

/** `retouche listen` always takes this port, so an app can name it in its Content-Security-Policy. */
export const LISTEN_PORT = 4747;

export const LISTEN_ORIGIN = `http://127.0.0.1:${LISTEN_PORT}`;

export const LIVE_HEADER = "x-retouche-live";

export const LIVE_KEEP_DAYS = 7;

export const LIVE_KEEP_MS = LIVE_KEEP_DAYS * 24 * 60 * 60_000;

export const LIVE_MAX_SHOTS = 80;

export const LIVE_MAX_STAMPS = 5;

export const LIVE_MAX_SESSION_BYTES = 2 * 1024 * 1024;

// Under the 4.5 MB a Vercel function accepts.
export const LIVE_MAX_SHOT_BYTES = 4 * 1024 * 1024;

export const LIVE_MAX_CLIP_BYTES = 4 * 1024 * 1024;

export const LIVE_SHOT_TYPE = "image/jpeg";

const { endedAt, language, moments, origin, passages, startedAt, revision } =
  voiceSessionSchema.shape;

const factSchema = z.string().max(1000);

const elementStampsSchema = z
  .array(stampSchema.nullable())
  .max(LIVE_MAX_STAMPS);

// No component and no source location: a page could name any file. Whoever receives the session
// works both out from the stamps, against its own repository.
const liveElementSchema = z.object({
  ariaLabel: factSchema.nullable(),
  placeholder: factSchema.nullable(),
  role: factSchema.nullable(),
  /** The element's own stamp, then those of the nearest elements around it written in other files. Null when it has none of its own: a library drew it. */
  stamps: elementStampsSchema,
  tag: factSchema,
  textContent: factSchema,
});

export type LiveElement = z.infer<typeof liveElementSchema>;

const liveMomentSchema = moments.element.extend({ element: liveElementSchema });

export type LiveMoment = z.infer<typeof liveMomentSchema>;

const liveShotSchema = voiceSessionSchema.shape.shots.element.omit({
  path: true,
});

export const liveSessionSchema = z.object({
  endedAt,
  id: voiceIdSchema,
  language: language.max(64),
  moments: z.array(liveMomentSchema).max(5000),
  origin: origin.max(300),
  passages: passages.max(5000),
  revision,
  shots: z.array(liveShotSchema).max(LIVE_MAX_SHOTS),
  startedAt,
});

export type LiveSession = z.infer<typeof liveSessionSchema>;

export const LIVE_FILE_EXTENSION = ".retouche.json";

export const liveFileSchema = z.object({
  format: z.literal("retouche-live"),
  session: liveSessionSchema,
  /** Shot id to a JPEG data URL. */
  shots: z.record(voiceIdSchema, z.string().startsWith("data:image/jpeg")),
  version: z.literal(1),
});

export type LiveFile = z.infer<typeof liveFileSchema>;

// The wire, the same for the listener and for the app's route:
//
//   POST {base}/sessions/{id}               LiveSession, whole every time   → LiveReceipt
//   POST {base}/sessions/{id}/shots/{shot}  JPEG bytes                      → 204
//   POST {base}/pair                        PairRequest, listener only      → PairAnswer
//   POST {base}/code                        LiveCodeRequest, route only     → LiveCode
//   POST {base}/transcribers                no body, route only             → VoiceTranscribers
//   POST {base}/transcript                  audio bytes, route only         → VoiceTranscript
//   GET  {base}/sessions                    read token, route only          → LiveListing
//   GET  {base}/sessions/{id}               read token, route only          → LiveSession
//   GET  {base}/sessions/{id}/shots/{shot}  read token, route only          → JPEG bytes
//
// Every request carries LIVE_HEADER, which a cross-site form or image cannot. A session is sent
// whole and answered with the shots still missing, so a lost request heals on the next one.

export const liveReceiptSchema = z.object({
  /** Null where the receiver can't know, as the app's route can't. */
  hasAgent: z.boolean().nullable(),
  missingShots: z.array(voiceIdSchema),
  revision: z.number().int(),
});

export type LiveReceipt = z.infer<typeof liveReceiptSchema>;

export const liveCodeRequestSchema = z.object({ stamps: elementStampsSchema });

export const liveCodePlaceSchema = z.object({
  /** The element from its first line on, without its indent. */
  code: z.string(),
  component: z.string().nullable(),
  /** Whether the element goes on after `code`. */
  isCut: z.boolean(),
  line: z.number().int().positive(),
  path: z.string(),
});

export type LiveCodePlace = z.infer<typeof liveCodePlaceSchema>;

export const liveCodeSchema = z.object({
  /** In the order of the stamps asked for, null for those not found. Null when the route shows no code. */
  places: z.array(liveCodePlaceSchema.nullable()).nullable(),
});

export type LiveCode = z.infer<typeof liveCodeSchema>;

export const livePairRequestSchema = z.object({ code: z.string().max(32) });

export const livePairAnswerSchema = z.object({ token: z.string().min(1) });

export type LivePairAnswer = z.infer<typeof livePairAnswerSchema>;

export const liveListingSchema = z.object({
  sessions: z.array(
    z.object({
      /** `<owner>.<session>`: the owner is a hash, so the reader never learns who it is. */
      key: z.string().regex(/^[\w-]{1,64}\.[\w-]{1,64}$/),
      revision: z.number().int(),
      startedAt: z.number(),
    })
  ),
});

export type LiveListing = z.infer<typeof liveListingSchema>;

export function liveSessionPath(session: string): string {
  return `/sessions/${session}`;
}

export function liveShotPath(session: string, shot: string): string {
  return `${liveSessionPath(session)}/shots/${shot}`;
}
