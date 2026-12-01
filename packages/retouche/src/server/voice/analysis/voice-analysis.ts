import type {
  VoiceAnalysisPreview,
  VoiceAnalysisRequest,
  VoiceAnalysisRun,
  VoiceSession,
} from "../../../protocol";
import type { VoiceRunStep } from "../../../voice/analysis-wire";
import { failure, type RouteOutcome } from "../../json-response";
import type { RouteEnv } from "../../options";
import { CANCELLED } from "../agents/agent-backend";
import type { AgentRegistry, RegisteredAgent } from "../agents/agent-registry";
import { runAgent } from "../agents/agent-run";
import { findShot, type StoredImage } from "../image-files";
import { createKeyedQueue } from "../keyed-queue";
import type { SessionStore } from "../session-store";
import {
  agentFeedbackSchema,
  FEEDBACK_SCHEMA_JSON,
  type FeedbackChanges,
  mapFeedback,
  mergeFeedback,
} from "./analysis-output";
import { ANALYSIS_SYSTEM, buildMaterial } from "./analysis-prompt";

export interface AnalyzerContext {
  agents: AgentRegistry;
  env: RouteEnv;
  store: SessionStore;
}

export type Analyzer = (
  request: VoiceAnalysisRequest,
  signal: AbortSignal,
  onStep: (step: VoiceRunStep) => void
) => Promise<RouteOutcome<VoiceSession>>;

const CHARS_PER_TOKEN = 4;

interface AnalysisRun {
  agent: RegisteredAgent;
  images: number;
  onStep: (step: VoiceRunStep) => void;
  settings: VoiceAnalysisRequest["settings"];
  signal: AbortSignal;
}

interface RunResult {
  outcome: { error: string } | { changes: FeedbackChanges };
  passageCount: number;
  run: VoiceAnalysisRun;
}

async function shotFiles(
  session: VoiceSession
): Promise<Map<string, StoredImage>> {
  const files = new Map<string, StoredImage>();
  for (const { id } of session.shots) {
    const file = await findShot(session.folder, id);
    if (file) {
      files.set(id, file);
    }
  }
  return files;
}

function applyRun(current: VoiceSession, result: RunResult): VoiceSession {
  const { outcome, run } = result;
  const runs = [...current.analysis.runs, run];
  if ("error" in outcome) {
    return {
      ...current,
      analysis: {
        ...current.analysis,
        agent: run.agent,
        error: outcome.error,
        runs,
      },
    };
  }
  const analysis = {
    agent: run.agent,
    at: run.at,
    error: null,
    passageCount: result.passageCount,
    runs,
  };
  return {
    ...current,
    analysis,
    feedback: mergeFeedback(current, outcome.changes),
  };
}

async function analyzeSession(
  session: VoiceSession,
  run: AnalysisRun,
  env: RouteEnv
): Promise<RunResult | null> {
  const material = buildMaterial(session, await shotFiles(session), run.images);
  let model: string | null = null;
  const reply = await runAgent({
    agent: run.agent,
    env,
    onStep: (step) => {
      if (step.kind === "model") {
        model = step.model;
      }
      run.onStep(step);
    },
    output: agentFeedbackSchema,
    prompt: {
      images: material.images,
      material: material.text,
      schemaJson: FEEDBACK_SCHEMA_JSON,
      system: ANALYSIS_SYSTEM,
    },
    settings: run.settings,
    signal: run.signal,
  });
  if (!reply.ok && reply.error === CANCELLED) {
    return null;
  }
  return {
    outcome: reply.ok
      ? { changes: mapFeedback(reply.value, { material, session }) }
      : { error: reply.error },
    passageCount: session.passages.length,
    run: {
      agent: run.agent.agent,
      at: Date.now(),
      images: material.images.length,
      model,
      passages: material.passages,
      usage: reply.usage,
    },
  };
}

export async function previewAnalysis(
  session: VoiceSession,
  images: number
): Promise<VoiceAnalysisPreview> {
  const material = buildMaterial(session, await shotFiles(session), images);
  return {
    images: material.shotIds,
    material: material.text,
    moments: material.moments,
    passages: material.passages,
    system: ANALYSIS_SYSTEM,
    textTokens: Math.ceil(
      (ANALYSIS_SYSTEM.length + material.text.length) / CHARS_PER_TOKEN
    ),
  };
}

function unavailable(agents: AgentRegistry, id: string): string {
  const known = agents.known.find((agent) => agent.id === id);
  return known
    ? `${known.name} is not available on this machine.`
    : `No coding agent "${id}" is set up for Retouche.`;
}

export function createAnalyzer(context: AnalyzerContext): Analyzer {
  const serialize = createKeyedQueue();
  const analyze = async (
    id: string,
    run: AnalysisRun
  ): Promise<RouteOutcome<VoiceSession>> => {
    const session = await context.store.read(id);
    if (!session) {
      return failure(`No voice session ${id}.`, 404);
    }
    const result =
      session.passages.length === 0
        ? null
        : await analyzeSession(session, run, context.env);
    if (result === null) {
      return { ok: true, value: session };
    }
    return await context.store.update(id, (current) => ({
      ok: true,
      value: applyRun(current, result),
    }));
  };
  return async (request, signal, onStep) => {
    const available = await context.agents.available();
    const agent = available.find((entry) => entry.agent.id === request.agent);
    if (!agent) {
      return failure(unavailable(context.agents, request.agent), 400);
    }
    return await serialize(
      request.session,
      async () =>
        await analyze(request.session, {
          agent,
          images: request.images,
          onStep,
          settings: request.settings,
          signal,
        })
    );
  };
}
