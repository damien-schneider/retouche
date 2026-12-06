import type {
  VoiceAgent,
  VoiceAnalysisPreview,
  VoiceSession,
} from "../../../../../protocol";
import type {
  VoiceAnalysisLine,
  VoiceRunStep,
} from "../../../../../voice/analysis-wire";

export function streamedAnalysis(
  steps: readonly VoiceRunStep[],
  finish: () => Promise<VoiceSession | null>
): Response {
  const encoder = new TextEncoder();
  const send = (
    controller: ReadableStreamDefaultController<Uint8Array>,
    line: VoiceAnalysisLine
  ) => {
    controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
  };
  const body = new ReadableStream<Uint8Array>({
    start: async (controller) => {
      for (const step of steps) {
        send(controller, { kind: "step", step });
      }
      const session = await finish();
      send(
        controller,
        session
          ? { kind: "done", session }
          : { error: "Not found.", kind: "failed", status: 404 }
      );
      controller.close();
    },
  });
  return new Response(body, {
    headers: { "content-type": "application/x-ndjson" },
  });
}

const SYSTEM = "Rewrite what was said into feedback cards.";

function sentPassages(session: VoiceSession): VoiceSession["passages"] {
  const fresh = session.passages.slice(session.analysis.passageCount);
  return fresh.length > 0 ? fresh : session.passages;
}

export function previewOf(
  session: VoiceSession,
  images: number
): VoiceAnalysisPreview {
  const passages = sentPassages(session);
  const momentIds = new Set(passages.flatMap(({ momentIds: ids }) => ids));
  const shotIds = session.moments.flatMap(({ id, shotId }) =>
    momentIds.has(id) && shotId !== null ? [shotId] : []
  );
  const material = passages.map(({ text }) => text).join("\n");
  const system = passages.length > 0 ? SYSTEM : "";
  return {
    images: shotIds.slice(0, images),
    material,
    moments: momentIds.size,
    passages: passages.length,
    system,
    textTokens: Math.ceil((system.length + material.length) / 4),
  };
}

export function analyzed(
  session: VoiceSession,
  sent: { agent: VoiceAgent; images: number },
  error: string | null
): VoiceSession {
  const { agent } = sent;
  const at = Date.now();
  const preview = previewOf(session, sent.images);
  const runs = [
    ...session.analysis.runs,
    {
      agent,
      at,
      images: preview.images.length,
      model: null,
      passages: preview.passages,
      usage: null,
    },
  ];
  if (error !== null) {
    const analysis = { ...session.analysis, agent, at, error, runs };
    return { ...session, analysis };
  }
  const feedback = session.passages.map((passage) => ({
    detail: `Looked at: ${passage.text}`,
    figure: null,
    id: `feedback-${passage.id}`,
    momentId: passage.momentIds[0] ?? null,
    passageIds: [passage.id],
    quote: passage.text,
    title: passage.text,
  }));
  const passageCount = session.passages.length;
  return {
    ...session,
    analysis: { agent, at, error, passageCount, runs },
    feedback,
  };
}
