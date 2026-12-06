import type {
  ContentBlock,
  SessionUpdate,
  ToolCallStatus,
  ToolCallUpdate,
  ToolKind,
} from "@agentclientprotocol/sdk";

import type {
  RunToolState,
  ToolAct,
  VoiceRunStep,
} from "../../../../voice/analysis-wire";

const ACP_ACTS: Record<ToolKind, ToolAct> = {
  delete: "edit",
  edit: "edit",
  execute: "run",
  fetch: "fetch",
  move: "edit",
  other: "other",
  read: "read",
  search: "search",
  switch_mode: "other",
  think: "think",
};

function acpAct(kind: ToolKind | null | undefined): ToolAct {
  return kind ? ACP_ACTS[kind] : "other";
}

export type UpdateReader = (update: SessionUpdate) => VoiceRunStep[];

const TOOL_STATES: Record<ToolCallStatus, RunToolState> = {
  completed: "done",
  failed: "failed",
  in_progress: "running",
  pending: "running",
};

function textSteps(
  kind: "answer" | "thinking",
  content: ContentBlock
): VoiceRunStep[] {
  return content.type === "text" && content.text !== ""
    ? [{ kind, text: content.text }]
    : [];
}

interface KnownTool {
  act: ToolAct;
  title: string;
}

function toolUpdateSteps(
  tools: Map<string, KnownTool>,
  update: ToolCallUpdate
): VoiceRunStep[] {
  const id = update.toolCallId;
  const known = tools.get(id);
  const title = update.title ?? known?.title;
  const status = update.status ?? null;
  if (title === undefined || (title === known?.title && status === null)) {
    return [];
  }
  const act = known?.act ?? "other";
  tools.set(id, { act, title });
  const state = TOOL_STATES[status ?? "in_progress"];
  return [{ act, id, kind: "tool", state, title }];
}

export function acpStepReader(): UpdateReader {
  const tools = new Map<string, KnownTool>();
  return (update) => {
    if (update.sessionUpdate === "agent_message_chunk") {
      return textSteps("answer", update.content);
    }
    if (update.sessionUpdate === "agent_thought_chunk") {
      return textSteps("thinking", update.content);
    }
    if (update.sessionUpdate === "tool_call") {
      const { title, toolCallId: id } = update;
      const act = acpAct(update.kind);
      tools.set(id, { act, title });
      const state = TOOL_STATES[update.status ?? "pending"];
      return [{ act, id, kind: "tool", state, title }];
    }
    return update.sessionUpdate === "tool_call_update"
      ? toolUpdateSteps(tools, update)
      : [];
  };
}
