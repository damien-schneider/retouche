import { z } from "zod";

import type { VoiceFeedback, VoiceSession } from "../../../protocol";
import type { AnalysisMaterial } from "./analysis-prompt";

const NULLABLE_STRING = { type: ["string", "null"] };

const STRINGS = { items: { type: "string" }, type: "array" };

export const FEEDBACK_SCHEMA_JSON = JSON.stringify({
  additionalProperties: false,
  properties: {
    items: {
      items: {
        additionalProperties: false,
        properties: {
          detail: { type: "string" },
          id: NULLABLE_STRING,
          moment: NULLABLE_STRING,
          passages: STRINGS,
          quote: { type: "string" },
          title: { type: "string" },
        },
        required: ["id", "title", "detail", "quote", "passages", "moment"],
        type: "object",
      },
      type: "array",
    },
    removed: STRINGS,
  },
  required: ["items", "removed"],
  type: "object",
});

export const agentFeedbackSchema = z.object({
  items: z.array(
    z.object({
      detail: z.string(),
      id: z.string().nullable(),
      moment: z.string().nullable(),
      passages: z.array(z.string()),
      quote: z.string(),
      title: z.string(),
    })
  ),
  removed: z.array(z.string()).default([]),
});

export type AgentFeedback = z.infer<typeof agentFeedbackSchema>;

export type AgentAnswer = z.input<typeof agentFeedbackSchema>;

type AgentItem = AgentFeedback["items"][number];

export interface FeedbackChanges {
  items: VoiceFeedback[];
  removed: string[];
}

interface MappingContext {
  material: AnalysisMaterial;
  session: VoiceSession;
}

const NUMBERED_ID = /^f-(?<number>\d+)$/;

function highestNumber(session: VoiceSession): number {
  return Math.max(
    0,
    ...[...session.feedback, ...session.dismissed].map(({ id }) =>
      Number(NUMBERED_ID.exec(id)?.groups?.number ?? 0)
    )
  );
}

function idsOf(
  aliases: readonly (string | null)[],
  ids: ReadonlyMap<string, string>
): string[] {
  return [
    ...new Set(aliases.flatMap((alias) => ids.get(alias?.trim() ?? "") ?? [])),
  ];
}

function revisedIds(
  items: readonly AgentItem[],
  feedbackIds: ReadonlyMap<string, string>
): (string | null)[] {
  const claimed = new Set<string>();
  return items.map((item) => {
    const [id] = idsOf([item.id], feedbackIds);
    if (id === undefined || claimed.has(id)) {
      return null;
    }
    claimed.add(id);
    return id;
  });
}

export function passageOrder(
  session: VoiceSession
): (a: string | undefined, b: string | undefined) => number {
  const startOf = new Map(
    session.passages.map(({ id, startMs }) => [id, startMs])
  );
  return (a, b) => (startOf.get(a ?? "") ?? 0) - (startOf.get(b ?? "") ?? 0);
}

export function mapFeedback(
  feedback: AgentFeedback,
  context: MappingContext
): FeedbackChanges {
  const { material, session } = context;
  const byStart = passageOrder(session);
  const revised = revisedIds(feedback.items, material.feedbackIds);
  let next = highestNumber(session);
  const items = feedback.items.flatMap((item, index): VoiceFeedback[] => {
    const passageIds = idsOf(item.passages, material.passageIds).toSorted(
      byStart
    );
    const title = item.title.trim();
    if (passageIds.length === 0 || title === "") {
      return [];
    }
    const [momentId = null] = idsOf([item.moment], material.momentIds);
    return [
      {
        detail: item.detail.trim(),
        figure: null,
        id: revised[index] ?? `f-${++next}`,
        momentId,
        passageIds,
        quote: item.quote.trim(),
        title,
      },
    ];
  });
  return { items, removed: idsOf(feedback.removed, material.feedbackIds) };
}

export function mergeFeedback(
  session: VoiceSession,
  changes: FeedbackChanges
): VoiceFeedback[] {
  const byStart = passageOrder(session);
  const gone = new Set([
    ...changes.removed,
    ...session.dismissed.map(({ id }) => id),
  ]);
  const latest = new Map(session.feedback.map((item) => [item.id, item]));
  const changed = new Set(changes.items.map(({ id }) => id));
  const revised = changes.items.map((item) => {
    const earlier = latest.get(item.id);
    return earlier?.momentId === item.momentId
      ? { ...item, figure: earlier.figure }
      : item;
  });
  return [...session.feedback.filter(({ id }) => !changed.has(id)), ...revised]
    .filter(({ id }) => !gone.has(id))
    .toSorted((a, b) => byStart(a.passageIds[0], b.passageIds[0]));
}
