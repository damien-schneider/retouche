import { z } from "zod";

import { voiceIdSchema } from "../../../protocol";
import { FOLLOW_OUTCOMES } from "../../../voice/follow-cards";
import {
  FOLLOW_PROMPT,
  FOLLOW_TOOL,
  mcpFollowPrompt,
} from "../../../voice/follow-prompt";
import type { RouteEnv } from "../../options";
import {
  type McpKit,
  type PropertySchema,
  type McpParams,
  type McpStdio,
  serveKit,
  type ToolReply,
} from "../mcp/mcp-server";
import { followNext } from "./follow-next";

interface McpOptions extends McpStdio {
  env: RouteEnv;
  project: string;
}

const MCP_WAIT_MS = 45_000;

function reportedNote(note: string | undefined): string | null {
  return note === undefined || note === "" ? null : note;
}

/** An agent's line on a card, from its MCP call or the CLI; a blank one is none. */
export const noteSchema = z.string().trim().optional().transform(reportedNote);

export const reportSchema = z.object({
  id: voiceIdSchema,
  note: noteSchema,
  outcome: z.enum(FOLLOW_OUTCOMES),
});

const followArgumentsSchema = z
  .object({ report: reportSchema.optional() })
  .default({});

export const REPORT_PROPERTIES = {
  id: { description: "The card's id, like f-3-1.", type: "string" },
  note: { description: "One line on what you did.", type: "string" },
  outcome: { enum: [...FOLLOW_OUTCOMES] },
} satisfies Record<string, PropertySchema>;

const TOOL_DESCRIPTION =
  "Waits for what the developer says next in their Retouche voice session and returns it: a feedback card or, in fast mode, their own words, with the element they pointed at, its call site and a screenshot. Report the card you just handled in the same call with `report`. Returns an idle note when nothing came in yet: call it again.";

const PROMPT_DESCRIPTION =
  "Follow the developer's Retouche voice sessions and make each change while they talk.";

async function nextFeedback(
  args: McpParams,
  options: McpOptions,
  stop: AbortSignal
): Promise<ToolReply> {
  const parsed = followArgumentsSchema.safeParse(args);
  if (!parsed.success) {
    return { isError: true, text: z.prettifyError(parsed.error) };
  }
  const outcome = await followNext({
    env: options.env,
    now: Date.now,
    project: options.project,
    reply: { kind: "mcp" },
    report: parsed.data.report ?? null,
    stop,
    waitMs: MCP_WAIT_MS,
    workspace: process.cwd(),
  });
  return outcome.ok
    ? { isError: false, text: outcome.value }
    : { isError: true, text: outcome.error };
}

function followKit(options: McpOptions): McpKit {
  return {
    prompts: [
      {
        description: PROMPT_DESCRIPTION,
        name: FOLLOW_PROMPT,
        text: mcpFollowPrompt,
      },
    ],
    tools: [
      {
        call: async (args, signal) => await nextFeedback(args, options, signal),
        entry: {
          description: TOOL_DESCRIPTION,
          inputSchema: {
            properties: {
              report: {
                properties: REPORT_PROPERTIES,
                required: ["id", "outcome"],
                type: "object",
              },
            },
            type: "object",
          },
          name: FOLLOW_TOOL,
        },
      },
    ],
  };
}

export async function serveMcp(options: McpOptions): Promise<void> {
  await serveKit(options, followKit(options));
}
