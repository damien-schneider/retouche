import type { VoiceSession } from "../../../protocol";
import type {
  VoiceAnalysisLine,
  VoiceRunStep,
} from "../../../voice/analysis-wire";
import { linesResponse, type RouteOutcome } from "../../json-response";

export type StreamedRun = (
  onStep: (step: VoiceRunStep) => void
) => Promise<RouteOutcome<VoiceSession>>;

function lastLine(outcome: RouteOutcome<VoiceSession>): VoiceAnalysisLine {
  return outcome.ok
    ? { kind: "done", session: outcome.value }
    : { error: outcome.error, kind: "failed", status: outcome.status };
}

export function analysisResponse(run: StreamedRun): Response {
  const encoder = new TextEncoder();
  let isOpen = true;
  const body = new ReadableStream<Uint8Array>({
    cancel: () => {
      isOpen = false;
    },
    start: async (controller) => {
      const send = (line: VoiceAnalysisLine) => {
        if (isOpen) {
          controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
        }
      };
      const outcome = await run((step) => {
        send({ kind: "step", step });
      });
      send(lastLine(outcome));
      if (isOpen) {
        controller.close();
      }
    },
  });
  return linesResponse(body);
}
