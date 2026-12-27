import { z } from "zod";

import { name, version } from "../package.json";
import { stampSchema } from "./stamp/stamp";

export const ROUTE_BASE = "/api/retouche";

export const CONFIG_FILE = "retouche.config.ts";

export const REQUEST_HEADER = "x-retouche";

export const ENDPOINTS = {
  release: "/release",
  source: "/source",
  status: "/status",
  voiceAgent: "/voice/agent",
  voiceAnalysis: "/voice/analysis",
  voiceApply: "/voice/apply",
  voiceFigure: "/voice/figure",
  voiceFollow: "/voice/follow",
  voiceHistory: "/voice/history",
  voiceSession: "/voice/session",
  voiceShot: "/voice/shot",
  voiceKey: "/voice/key",
  voiceModel: "/voice/model",
  voiceStream: "/voice/stream",
  voiceTranscript: "/voice/transcript",
} as const;

export const EDITORS = [
  "cursor",
  "vscode",
  "webstorm",
  "windsurf",
  "zed",
] as const;

export type EditorId = (typeof EDITORS)[number];

// The link scheme each editor registers with the system when installed.
export const EDITOR_SCHEMES: Record<EditorId, string> = {
  cursor: "cursor",
  vscode: "vscode",
  webstorm: "webstorm",
  windsurf: "windsurf",
  zed: "zed",
};

export const STATUS_MARKER = "retouche";

// The overlay and the dev route are built together, so a different version
// means a dev server still running another release, even one with the same answers.
// Typed so the declarations don't import package.json, which tsgo can't declare.
export const RETOUCHE_VERSION: string = version;

export const RETOUCHE_PACKAGE: string = name;

export const STATUS_VOICE_PARAM = "voice";

export const BUILT_IN_AGENTS = [
  { id: "claude", name: "Claude Code" },
  { id: "codex", name: "Codex" },
  { id: "mastracode", name: "Mastra Code" },
  { id: "omp", name: "Oh My Pi" },
] as const;

export type BuiltInAgentId = (typeof BUILT_IN_AGENTS)[number]["id"];

export const VOICE_ID = /^[\w-]{1,64}$/;

export const voiceIdSchema = z.string().regex(VOICE_ID);

export const voiceAgentSchema = z.object({
  id: voiceIdSchema,
  name: z.string().min(1),
});

export type VoiceAgent = z.infer<typeof voiceAgentSchema>;

export const AGENT_STATES = ["ready", "signed-out", "unchecked"] as const;

export type AgentState = (typeof AGENT_STATES)[number];

// `acp` agents can also edit the code. `adapter` names the catalog entry that
// would let a `command` agent edit, when it has one.
const listedAgentSchema = voiceAgentSchema.extend({
  adapter: voiceIdSchema.optional(),
  hasSettings: z.boolean().default(false),
  kind: z.enum(["acp", "command", "endpoint"]),
  state: z.enum(AGENT_STATES),
});

export type ListedAgent = z.infer<typeof listedAgentSchema>;

const catalogAgentSchema = z.object({
  description: z.string(),
  id: voiceIdSchema,
  install: z.string().nullable(),
  name: z.string().min(1),
  url: z.string().nullable(),
});

export type CatalogAgent = z.infer<typeof catalogAgentSchema>;

export const AGENT_SETTING_CATEGORIES = [
  "model",
  "thought_level",
  "speed",
] as const;

export type AgentSettingCategory = (typeof AGENT_SETTING_CATEGORIES)[number];

const choiceSchema = z.string().min(1).optional();

export const agentChoicesSchema = z.object({
  model: choiceSchema,
  speed: choiceSchema,
  thought_level: choiceSchema,
} satisfies Record<AgentSettingCategory, typeof choiceSchema>);

export type AgentChoices = z.infer<typeof agentChoicesSchema>;

export const TRANSCRIBER_PROVIDERS = ["groq", "mistral", "openai"] as const;

export type TranscriberProvider = (typeof TRANSCRIBER_PROVIDERS)[number];

export const TRANSCRIBER_PROVIDER_NAMES: Record<TranscriberProvider, string> = {
  groq: "Groq",
  mistral: "Mistral",
  openai: "OpenAI",
};

export const LOCAL_MODELS = [
  "local-small",
  "local-medium",
  "local-large",
] as const;

export type LocalModel = (typeof LOCAL_MODELS)[number];

export const localModelSchema = z.enum(LOCAL_MODELS);

export const STREAMED_TRANSCRIBERS: readonly string[] = [
  "mistral",
  ...LOCAL_MODELS,
] satisfies (TranscriberProvider | LocalModel)[];

export const transcriberProviderSchema = z.enum(TRANSCRIBER_PROVIDERS);

export const listedTranscriberSchema = z.discriminatedUnion("source", [
  z.object({
    id: voiceIdSchema,
    name: z.string().min(1),
    source: z.literal("config"),
  }),
  z.object({
    id: transcriberProviderSchema,
    name: z.string().min(1),
    source: z.literal("saved"),
  }),
  z.object({
    id: transcriberProviderSchema,
    keyEnv: z.string().min(1),
    name: z.string().min(1),
    source: z.literal("env"),
  }),
  z.object({
    download: z.number().int().nonnegative(),
    folder: z.string().min(1),
    id: localModelSchema,
    model: z.string().min(1),
    name: z.string().min(1),
    source: z.literal("local"),
    state: z.enum(["missing", "downloading", "ready"]),
  }),
]);

export type ListedTranscriber = z.infer<typeof listedTranscriberSchema>;

export const routeMarkerSchema = z.object({
  marker: z.literal(STATUS_MARKER),
});

const followSetupSchema = z.object({
  command: z.string(),
  project: voiceIdSchema,
});

export type FollowSetup = z.infer<typeof followSetupSchema>;

export const statusSchema = routeMarkerSchema.extend({
  agents: z.array(listedAgentSchema).default([]),
  catalog: z.array(catalogAgentSchema).default([]),
  editor: z.enum(EDITORS),
  follow: followSetupSchema.nullable().default(null),
  // An agent was still being asked when the list went out: ask again shortly.
  isListing: z.boolean().default(false),
  transcribers: z.array(listedTranscriberSchema).default([]),
  version: z.string(),
});

export type RouteStatus = z.infer<typeof statusSchema>;

// `update` is the release npm's `latest` tag points to when it is newer than
// the running one; null when this is the latest, or npm could not be asked.
export const releaseSchema = z.object({ update: z.string().nullable() });

export type RouteRelease = z.infer<typeof releaseSchema>;

const voiceRectSchema = z.object({
  height: z.number(),
  width: z.number(),
  x: z.number(),
  y: z.number(),
});

export type VoiceRect = z.infer<typeof voiceRectSchema>;

const voiceSiteSchema = z.object({
  absolutePath: z.string().nullable(),
  // Set on a site worked out from a stamp: the code as deployed, and whether the file still reads the same.
  deployed: z.object({ code: z.string(), isCurrent: z.boolean() }).optional(),
  line: z.number().int().nullable(),
  path: z.string(),
});

export type VoiceSite = z.infer<typeof voiceSiteSchema>;

const voiceElementFields = {
  // Set with `stamps`: the nearest elements around this one that other files render.
  around: z.array(voiceSiteSchema).optional(),
  callSite: voiceSiteSchema.nullable(),
  component: z.string().nullable(),
  componentSite: voiceSiteSchema.nullable(),
  role: z.string().nullable(),
  // Recorded in production, where React keeps no source location.
  stamps: z.array(stampSchema.nullable()).optional(),
  tag: z.string(),
};

const voiceElementSchema = z.union([
  // What the element reads as, as found on the page. `elementLabel` derives what views and prompts show.
  z.object({
    ...voiceElementFields,
    ariaLabel: z.string().nullable(),
    placeholder: z.string().nullable(),
    textContent: z.string(),
  }),
  // Sessions recorded before the raw sources kept only the label, already derived.
  z.object({ ...voiceElementFields, text: z.string() }),
]);

export type VoiceElement = z.infer<typeof voiceElementSchema>;

const LABEL_LENGTH = 80;
const WHITESPACE = /\s+/g;

function onOneLine(text: string | null): string {
  return text?.replaceAll(WHITESPACE, " ").trim() ?? "";
}

// What a view or a prompt calls the element: its accessible name when it has one, on one short line.
export function elementLabel(element: VoiceElement): string {
  if ("text" in element) {
    return element.text;
  }
  // An empty aria-label names nothing: a screen reader falls through to the text too.
  const text =
    [element.ariaLabel, element.placeholder, element.textContent]
      .map(onOneLine)
      .find((line) => line !== "") ?? "";
  return text.length > LABEL_LENGTH
    ? `${text.slice(0, LABEL_LENGTH - 1).trimEnd()}…`
    : text;
}

// Where the element is written: the line that renders it, or its component when that line is unknown.
export function elementSite(element: VoiceElement): VoiceSite | null {
  return element.callSite ?? element.componentSite;
}

const VOICE_MOMENT_KINDS = ["click", "point"] as const;

const voiceMomentSchema = z.object({
  atMs: z.number().nonnegative(),
  durationMs: z.number().nonnegative(),
  element: voiceElementSchema,
  id: voiceIdSchema,
  kind: z.enum(VOICE_MOMENT_KINDS),
  page: z.string(),
  // getBoundingClientRect() and getClientRects() as measured, one box per line for an element that wraps.
  // Sessions recorded before `rects` lack it, which is not the same as measuring none.
  rect: voiceRectSchema,
  rects: z.array(voiceRectSchema).optional(),
  shotId: voiceIdSchema.nullable(),
});

export type VoiceMoment = z.infer<typeof voiceMomentSchema>;

export const wordTimesSchema = z.array(z.number().nonnegative()).max(2000);

const voicePassageSchema = z.object({
  endMs: z.number().nonnegative(),
  id: voiceIdSchema,
  momentIds: z.array(voiceIdSchema),
  page: z.string(),
  startMs: z.number().nonnegative(),
  text: z.string(),
  wordMs: wordTimesSchema.optional(),
});

export type VoicePassage = z.infer<typeof voicePassageSchema>;

const voiceShotSchema = z.object({
  atMs: z.number().nonnegative(),
  height: z.number().positive(),
  id: voiceIdSchema,
  page: z.string(),
  width: z.number().positive(),
});

export type VoiceShot = z.infer<typeof voiceShotSchema>;

const voiceStoredShotSchema = voiceShotSchema.extend({ path: z.string() });

export type VoiceStoredShot = z.infer<typeof voiceStoredShotSchema>;

const voiceFeedbackSchema = z.object({
  detail: z.string(),
  figure: z.string().nullable(),
  id: voiceIdSchema,
  momentId: voiceIdSchema.nullable(),
  passageIds: z.array(voiceIdSchema),
  quote: z.string(),
  title: z.string(),
});

export type VoiceFeedback = z.infer<typeof voiceFeedbackSchema>;

const tokenCountSchema = z.number().int().nonnegative().nullable();

const voiceUsageSchema = z.object({
  cachedTokens: tokenCountSchema,
  costUsd: z.number().nonnegative().nullable(),
  inputTokens: tokenCountSchema,
  outputTokens: tokenCountSchema,
});

export type VoiceUsage = z.infer<typeof voiceUsageSchema>;

const voiceAnalysisRunSchema = z.object({
  agent: voiceAgentSchema,
  at: z.number(),
  images: z.number().int().nonnegative(),
  model: z.string().nullable().default(null),
  passages: z.number().int().nonnegative(),
  usage: voiceUsageSchema.nullable(),
});

export type VoiceAnalysisRun = z.infer<typeof voiceAnalysisRunSchema>;

const voiceAnalysisSchema = z.object({
  agent: voiceAgentSchema.nullable(),
  at: z.number().nullable(),
  error: z.string().nullable(),
  passageCount: z.number().int().nonnegative(),
  runs: z.array(voiceAnalysisRunSchema).default([]),
});

export const voiceSessionSchema = z.object({
  analysis: voiceAnalysisSchema,
  dismissed: z.array(voiceFeedbackSchema),
  endedAt: z.number().nullable(),
  feedback: z.array(voiceFeedbackSchema),
  folder: z.string(),
  id: voiceIdSchema,
  language: z.string(),
  // Recorded in production. An agent is handed only what is in "follow".
  live: z.enum(["follow", "review"]).optional(),
  moments: z.array(voiceMomentSchema),
  origin: z.string(),
  passages: z.array(voicePassageSchema),
  // Counts the writes to the session, so an answer that arrives late is told from a newer one.
  // Sessions recorded before it lack it.
  revision: z.number().int().default(0),
  shots: z.array(voiceStoredShotSchema),
  startedAt: z.number(),
  undoAsked: z.array(voiceIdSchema).default([]),
});

export type VoiceSession = z.infer<typeof voiceSessionSchema>;

export const voiceSessionRequestSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("create"),
    language: z.string().min(1),
    origin: z.string(),
    startedAt: z.number(),
  }),
  z.object({
    id: voiceIdSchema,
    kind: z.literal("record"),
    moments: z.array(voiceMomentSchema),
    passages: z.array(voicePassageSchema),
  }),
  z.object({
    endedAt: z.number().nullable(),
    id: voiceIdSchema,
    kind: z.literal("end"),
  }),
  z.object({
    feedbackId: voiceIdSchema,
    id: voiceIdSchema,
    kind: z.literal(["dismiss", "restore", "undo"]),
  }),
]);

export type VoiceSessionRequest = z.infer<typeof voiceSessionRequestSchema>;

export const voiceSessionSummarySchema = z.object({
  id: voiceIdSchema,
  itemCount: z.number().int().nonnegative(),
  label: z.string(),
  page: z.string().nullable(),
  recordedMs: z.number().nonnegative(),
  startedAt: z.number(),
});

export type VoiceSessionSummary = z.infer<typeof voiceSessionSummarySchema>;

export const voiceHistorySchema = z.object({
  sessions: z.array(voiceSessionSummarySchema),
});

export type VoiceHistory = z.infer<typeof voiceHistorySchema>;

export const voiceHistoryRequestSchema = z.object({ delete: voiceIdSchema });

export type VoiceHistoryRequest = z.infer<typeof voiceHistoryRequestSchema>;

export const voiceShotUploadSchema = z.object({
  image: z.string().startsWith("data:image/"),
  session: voiceIdSchema,
  shot: voiceShotSchema,
});

export type VoiceShotUpload = z.infer<typeof voiceShotUploadSchema>;

export const voiceFigureUploadSchema = z.object({
  feedback: voiceIdSchema,
  image: z.string().startsWith("data:image/png"),
  moment: voiceIdSchema,
  session: voiceIdSchema,
});

export type VoiceFigureUpload = z.infer<typeof voiceFigureUploadSchema>;

export const VOICE_MAX_IMAGES = 8;

const imageCountSchema = z.coerce.number().int().min(0).max(VOICE_MAX_IMAGES);

export const voiceAnalysisRequestSchema = z.object({
  agent: voiceIdSchema,
  images: imageCountSchema,
  session: voiceIdSchema,
  settings: agentChoicesSchema.default({}),
});

export type VoiceAnalysisRequest = z.infer<typeof voiceAnalysisRequestSchema>;

export const voiceAnalysisQuerySchema = z.object({
  images: imageCountSchema,
  session: voiceIdSchema,
});

export const voiceAnalysisPreviewSchema = z.object({
  images: z.array(voiceIdSchema),
  material: z.string(),
  moments: z.number().int().nonnegative(),
  passages: z.number().int().nonnegative(),
  system: z.string(),
  textTokens: z.number().int().nonnegative(),
});

export type VoiceAnalysisPreview = z.infer<typeof voiceAnalysisPreviewSchema>;

const lineRangeSchema = z.object({
  end: z.number().int(),
  start: z.number().int(),
});

export type LineRange = z.infer<typeof lineRangeSchema>;

export const sourceFileSchema = z.object({
  absolutePath: z.string(),
  code: z.string(),
  column: z.number().int().nullable(),
  elementLines: lineRangeSchema.nullable(),
  line: z.number().int().nullable(),
  path: z.string(),
});

export type SourceFile = z.infer<typeof sourceFileSchema>;

export const errorBodySchema = z.object({ error: z.string() });

export type ErrorBody = z.infer<typeof errorBodySchema>;

export const unpairedBodySchema = errorBodySchema.extend({
  pair: z.number().int().min(1).max(65_535),
});

export type UnpairedBody = z.infer<typeof unpairedBodySchema>;

export const pairTokenSchema = z.object({ token: z.string().min(1) });

export type PairToken = z.infer<typeof pairTokenSchema>;

export const SERVER_FRAME_ORIGIN = String.raw`(?:about|rsc)://React/[^/\s)]+/`;
export const SERVER_FRAME_PREFIX = new RegExp(`^${SERVER_FRAME_ORIGIN}`);

export function isServerFrame(fileName: string): boolean {
  return SERVER_FRAME_PREFIX.test(fileName);
}
