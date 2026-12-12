import { z } from "zod";

import { agentChoicesSchema, voiceIdSchema } from "../../protocol";
import { voiceRunStepSchema } from "../analysis-wire";

export const APPLY_EVENTS = [
  "new",
  "revised",
  "said",
  "taken-back",
  "undo",
] as const;

const PERMISSION_KINDS = [
  "allow_always",
  "allow_once",
  "reject_always",
  "reject_once",
] as const;

const approvalOptionSchema = z.object({
  id: z.string().min(1),
  /** The agent's kind for a permission option; null for a choice in its form. */
  kind: z.enum(PERMISSION_KINDS).nullable(),
  name: z.string(),
});

export type ApprovalOption = z.infer<typeof approvalOptionSchema>;

// Stop, no voice session for too long, or the agent failed or left.
const applyEndingSchema = z.object({
  end: z.enum(["failed", "rested", "stopped"]),
  reason: z.string(),
});

export type ApplyEnding = z.infer<typeof applyEndingSchema>;

/**
 * One line of `apply.jsonl`: what the edit harness did, in order. The stream
 * route sends these lines as they are, so a page that reloads reads them
 * again from its cursor.
 */
export const applyLineSchema = z.discriminatedUnion("kind", [
  z.object({ agent: z.string(), at: z.number(), kind: z.literal("started") }),
  z.object({
    card: voiceIdSchema.nullable(),
    event: z.enum(APPLY_EVENTS),
    kind: z.literal("turn"),
  }),
  z.object({ kind: z.literal("step"), step: voiceRunStepSchema }),
  z.object({
    id: z.string(),
    kind: z.literal("approval"),
    options: z.array(approvalOptionSchema),
    title: z.string(),
  }),
  z.object({
    id: z.string(),
    kind: z.literal("answered"),
    optionId: z.string().nullable(),
  }),
  z.object({
    card: voiceIdSchema.nullable(),
    isReported: z.boolean(),
    kind: z.literal("turn-end"),
    stopReason: z.string(),
  }),
  applyEndingSchema.extend({ at: z.number(), kind: z.literal("exited") }),
]);

export type ApplyLine = z.infer<typeof applyLineSchema>;

export const applyRequestSchema = z.discriminatedUnion("kind", [
  z.object({
    agent: voiceIdSchema,
    kind: z.literal("start"),
    /** The session the page shows: once ended, edit mode applies its cards. */
    session: voiceIdSchema.nullable(),
    settings: agentChoicesSchema,
  }),
  z.object({ kind: z.literal("settings"), settings: agentChoicesSchema }),
  z.object({
    id: z.string().min(1),
    kind: z.literal("answer"),
    optionId: z.string().min(1).nullable(),
  }),
  z.object({ kind: z.literal("stop") }),
]);

export type ApplyRequest = z.infer<typeof applyRequestSchema>;

export const applyStatusSchema = z.object({
  isEnabled: z.boolean(),
  run: z.object({ agent: z.string(), startedAt: z.number() }).nullable(),
});

export type ApplyStatus = z.infer<typeof applyStatusSchema>;

export const applyCursorSchema = z.object({
  cursor: z.coerce.number().int().min(0),
});
