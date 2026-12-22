import type { VoiceSession } from "../../../protocol";
import type {
  VoiceAnalysisLine,
  VoiceRunStep,
} from "../../../voice/analysis-wire";
import { failure, linesResponse, type RouteOutcome } from "../../json-response";

type StreamedRun = (
  onStep: (step: VoiceRunStep) => void
) => Promise<RouteOutcome<VoiceSession>>;

function lastLine(outcome: RouteOutcome<VoiceSession>): VoiceAnalysisLine {
  return outcome.ok
    ? { kind: "done", session: outcome.value }
    : { error: outcome.error, kind: "failed", status: outcome.status };
}

async function settled(
  run: StreamedRun,
  onStep: (step: VoiceRunStep) => void
): Promise<RouteOutcome<VoiceSession>> {
  try {
    return await run(onStep);
  } catch (error) {
    // The response has started: only a line can still say what went wrong.
    const reason = error instanceof Error ? error.message : String(error);
    return failure(`Retouche could not finish this run: ${reason}`, 500);
  }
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
      const outcome = await settled(run, (step) => {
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
