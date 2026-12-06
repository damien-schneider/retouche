import { z } from "zod";

import {
  localModelSchema,
  voiceIdSchema,
  wordTimesSchema,
  transcriberProviderSchema,
  listedTranscriberSchema,
} from "../protocol";

export const languageCodeSchema = z.string().regex(/^[a-z]{2,3}$/);

export const voiceTranscriptRequestSchema = z.object({
  audio: z.string().startsWith("data:audio/"),
  language: languageCodeSchema.optional(),
  transcriber: voiceIdSchema,
});

export type VoiceTranscriptRequest = z.infer<
  typeof voiceTranscriptRequestSchema
>;

export const voiceTranscriptSchema = z.object({
  text: z.string(),
  wordOffsetMs: wordTimesSchema.optional(),
});

export type VoiceTranscript = z.infer<typeof voiceTranscriptSchema>;

const pcmSchema = z.base64().max(2_000_000);

export const PHRASE_MAX_LENGTH = 100;

export const voiceStreamRequestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("open"),
    audio: pcmSchema,
    language: z.string().max(35),
    phrases: z.array(z.string().max(PHRASE_MAX_LENGTH)).max(100),
    sampleRate: z.number().int().min(8000).max(96_000),
    transcriber: voiceIdSchema,
  }),
  z.object({
    action: z.literal("append"),
    audio: pcmSchema,
    stream: voiceIdSchema,
  }),
  z.object({
    action: z.literal("end"),
    audio: pcmSchema,
    stream: voiceIdSchema,
  }),
]);

export type VoiceStreamRequest = z.infer<typeof voiceStreamRequestSchema>;

export const voiceStreamSchema = z.object({
  stream: voiceIdSchema,
  text: z.string(),
});

export type VoiceStream = z.infer<typeof voiceStreamSchema>;

export const voiceKeyRequestSchema = z.object({
  key: z.string().trim().min(1).nullable(),
  provider: transcriberProviderSchema,
});

export type VoiceKeyRequest = z.infer<typeof voiceKeyRequestSchema>;

export const voiceTranscribersSchema = z.object({
  transcribers: z.array(listedTranscriberSchema),
});

export type VoiceTranscribers = z.infer<typeof voiceTranscribersSchema>;

export const voiceModelRequestSchema = z.object({
  action: z.enum(["download", "cancel", "delete", "warm"]),
  model: localModelSchema,
});

export type VoiceModelRequest = z.infer<typeof voiceModelRequestSchema>;

export const voiceModelLineSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("progress"),
    received: z.number().nonnegative(),
    total: z.number().nonnegative(),
  }),
  z.object({ kind: z.literal("done") }),
  z.object({ kind: z.literal("cancelled") }),
  z.object({ error: z.string(), kind: z.literal("failed") }),
]);

export type VoiceModelLine = z.infer<typeof voiceModelLineSchema>;
