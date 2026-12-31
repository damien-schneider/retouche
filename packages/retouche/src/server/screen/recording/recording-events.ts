import { z } from "zod";

// What the Retouche apps write, one JSON object per line. Their halves are
// apps/desktop/crates/core/src/recording/event.rs and
// apps/mac/Sources/RetoucheKit/Recording/RecordingEvent.swift, and the tests of
// all sides check __tests__/recording.jsonl. Only the first of the two writes
// what is in __tests__/recording-additions.jsonl.
export const RECORDING_VERSION = 1;

const atMs = z.number().int().nonnegative();

const pointSchema = z.object({ x: z.number(), y: z.number() });

/** In points of the screen. */
const frameSchema = pointSchema.extend({
  height: z.number(),
  width: z.number(),
});

export type Frame = z.infer<typeof frameSchema>;

const placeFields = {
  app: z.object({
    /** The project it was built from, when it tells. */
    folder: z.string().optional(),
    name: z.string(),
    path: z.string().optional(),
  }),
  page: z
    .object({
      folder: z.string().optional(),
      title: z.string().optional(),
      url: z.string(),
    })
    .optional(),
  /** The project open in it. Several when nothing tells which. */
  projects: z.array(z.string()).optional(),
  window: z.string().optional(),
};

const placeSchema = z.object(placeFields);

/** An app, with the window and the page it shows. */
export type Place = z.infer<typeof placeSchema>;

const surroundingFields = {
  classes: z.array(z.string()),
  id: z.string().optional(),
  role: z.string(),
};

const pointedSchema = z.object({
  ...placeFields,
  atMs,
  element: z.object({
    ...surroundingFields,
    /** What a link leads to, where an image comes from, or the path of a file. */
    address: z.string().optional(),
    frame: frameSchema,
    label: z.string(),
    /** "disabled", "on", "expanded"… */
    states: z.array(z.string()).optional(),
  }),
  id: z.string(),
  inside: z.array(
    z.object({ ...surroundingFields, label: z.string().optional() })
  ),
  pointer: pointSchema,
  type: z.literal("pointed"),
});

export type Pointed = z.infer<typeof pointedSchema>;

const selectedSchema = z.object({
  ...placeFields,
  atMs,
  /** Where it is in the code, when the editor tells. */
  code: z
    .object({
      file: z.string(),
      firstLine: z.number().int(),
      lastLine: z.number().int(),
    })
    .optional(),
  id: z.string(),
  text: z.string(),
  type: z.literal("selected"),
});

export type Selected = z.infer<typeof selectedSchema>;

const startedSchema = z.object({
  at: z.iso.datetime().transform((at) => Date.parse(at)),
  /** The first recording of the conversation it goes on with, which may be deleted by now. */
  continues: z.string().optional(),
  language: z.string().optional(),
  pid: z.number().int(),
  type: z.literal("started"),
  version: z.literal(RECORDING_VERSION),
});

export type Started = z.infer<typeof startedSchema>;

const saidSchema = z.object({
  endMs: atMs,
  startMs: atMs,
  type: z.literal("said"),
  words: z.array(z.object({ atMs, text: z.string() })).min(1),
});

export type Said = z.infer<typeof saidSchema>;

export const recordingEventSchema = z.discriminatedUnion("type", [
  startedSchema,
  z.object({ ...placeFields, atMs, type: z.literal("focused") }),
  pointedSchema,
  z.object({ atMs, moment: z.string(), type: z.literal("clicked") }),
  z.object({ atMs, moment: z.string(), type: z.literal("left") }),
  selectedSchema,
  z.object({ atMs, type: z.literal("deselected") }),
  z.object({ atMs, type: z.literal("speaking") }),
  z.object({ atMs, type: z.literal("quiet") }),
  saidSchema,
  z.object({
    atMs,
    moment: z.string(),
    /** The window a while after the click. */
    picture: z.string(),
    type: z.literal("resulted"),
  }),
  z.object({
    /** The main ones of the element, as `#rrggbb`, the most common first. */
    colors: z.array(z.string()).optional(),
    moment: z.string(),
    screen: z.string().optional(),
    type: z.literal("pictured"),
    window: z.string(),
    // Recordings made before 2026-12-28 don't tell.
    windowFrame: frameSchema.optional(),
  }),
  z.object({ atMs, type: z.literal("ended") }),
]);

export type RecordingEvent = z.infer<typeof recordingEventSchema>;
