import { readFile } from "node:fs/promises";

import { z } from "zod";

import type { VoiceUsage } from "../../../protocol";
import type { RouteEnv } from "../../options";
import type { AgentBackend, AgentPrompt } from "../agents/agent-backend";
import { jsonAnswer, jsonAnswerInstruction } from "../agents/text-answer";
import { lenient, tokenCount } from "../agents/usage";
import type { EndpointAgentConfig } from "../voice-options";
import { callEndpoint, endpointKey } from "./endpoint-call";

const usageSchema = z.object({
  completion_tokens: tokenCount,
  prompt_tokens: tokenCount,
  prompt_tokens_details: lenient(z.object({ cached_tokens: tokenCount })),
});

type ChatUsage = z.infer<typeof usageSchema>;

function voiceUsage(usage: ChatUsage | null): VoiceUsage | null {
  return (
    usage && {
      cachedTokens: usage.prompt_tokens_details?.cached_tokens ?? null,
      costUsd: null,
      inputTokens: usage.prompt_tokens,
      outputTokens: usage.completion_tokens,
    }
  );
}

const chatCompletionSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z
            .string()
            .nullish()
            .transform((content) => content ?? ""),
        }),
      })
    )
    .min(1),
  usage: lenient(usageSchema),
});

interface ImagePart {
  image_url: { url: string };
  type: "image_url";
}

interface TextPart {
  text: string;
  type: "text";
}

async function userContent(
  prompt: AgentPrompt
): Promise<(ImagePart | TextPart)[]> {
  const images = await Promise.all(
    prompt.images.map(async (image): Promise<ImagePart> => ({
      image_url: {
        url: `data:${image.mediaType};base64,${await readFile(image.path, "base64")}`,
      },
      type: "image_url",
    }))
  );
  return [
    {
      text: `${prompt.material}\n\n${jsonAnswerInstruction(prompt.schemaJson)}`,
      type: "text",
    },
    ...images,
  ];
}

async function chatRequest(
  config: EndpointAgentConfig,
  prompt: AgentPrompt
): Promise<string> {
  const schema: unknown = JSON.parse(prompt.schemaJson);
  return JSON.stringify({
    messages: [
      { content: prompt.system, role: "system" },
      { content: await userContent(prompt), role: "user" },
    ],
    model: config.model,
    response_format: {
      json_schema: { name: "feedback", schema },
      type: "json_schema",
    },
  });
}

export function createEndpointBackend(
  config: EndpointAgentConfig,
  env: RouteEnv
): AgentBackend {
  return {
    run: async ({ onStep, prompt, signal }) => {
      onStep({ kind: "model", model: config.model });
      const reply = await callEndpoint({
        answer: chatCompletionSchema,
        body: await chatRequest(config, prompt),
        config,
        key: endpointKey(config, env),
        path: "/chat/completions",
        signal,
      });
      if (!reply.ok) {
        return { error: reply.error, ok: false, usage: null };
      }
      const content = reply.body.choices[0]?.message.content ?? "";
      if (content !== "") {
        onStep({ kind: "answer", text: content });
      }
      return jsonAnswer(content, voiceUsage(reply.body.usage));
    },
  };
}
