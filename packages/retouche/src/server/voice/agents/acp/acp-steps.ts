import type {
  ContentBlock,
  SessionUpdate,
  ToolCallStatus,
  ToolCallUpdate,
} from "@agentclientprotocol/sdk";

import type {
  RunToolState,
  VoiceRunStep,
} from "../../../../voice/analysis-wire";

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

function toolUpdateSteps(
  titles: Map<string, string>,
  update: ToolCallUpdate
): VoiceRunStep[] {
  const id = update.toolCallId;
  const known = titles.get(id);
  const title = update.title ?? known;
  const status = update.status ?? null;
  if (title === undefined || (title === known && status === null)) {
    return [];
  }
  titles.set(id, title);
  return [
    { id, kind: "tool", state: TOOL_STATES[status ?? "in_progress"], title },
  ];
}

export function acpStepReader(): UpdateReader {
  const titles = new Map<string, string>();
  return (update) => {
    if (update.sessionUpdate === "agent_message_chunk") {
      return textSteps("answer", update.content);
    }
    if (update.sessionUpdate === "agent_thought_chunk") {
      return textSteps("thinking", update.content);
    }
    if (update.sessionUpdate === "tool_call") {
      const { title, toolCallId: id } = update;
      titles.set(id, title);
      const state = TOOL_STATES[update.status ?? "pending"];
      return [{ id, kind: "tool", state, title }];
    }
    return update.sessionUpdate === "tool_call_update"
      ? toolUpdateSteps(titles, update)
      : [];
  };
}
