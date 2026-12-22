import type { VoiceUsage } from "../../../protocol";
import type { BackendReply } from "./agent-backend";

export function jsonAnswerInstruction(schemaJson: string): string {
  return [
    "Answer with only one JSON object matching this JSON Schema, with no prose before or after it and no code fence:",
    schemaJson,
  ].join("\n\n");
}

export function jsonAnswer(
  text: string,
  usage: VoiceUsage | null
): BackendReply {
  const end = text.lastIndexOf("}") + 1;
  // An agent may write a sentence first, with a `{` of its own.
  for (
    let start = text.indexOf("{");
    start !== -1 && start < end;
    start = text.indexOf("{", start + 1)
  ) {
    try {
      const output: unknown = JSON.parse(text.slice(start, end));
      return { ok: true, output, usage };
    } catch {
      // Not the start of the answer: try the next one.
    }
  }
  return { ok: true, output: null, usage };
}
