import {
  ENDPOINTS,
  type VoiceAgent,
  type VoiceAnalysisRequest,
  type VoiceSession,
} from "../../../../protocol";
import {
  type RunToolState,
  type ToolAct,
  type VoiceRunStep,
  voiceAnalysisLineSchema,
} from "../../../../voice/analysis-wire";
import { DevRouteError, streamDevRoute } from "../../../route/dev-route";

export interface RunTool {
  act: ToolAct;
  id: string;
  state: RunToolState;
  title: string;
}

export interface RunSteps {
  answer: string;
  model: string | null;
  thinking: string;
  thinkingFrom: number;
  tools: RunTool[];
}

export interface RunActivity extends RunSteps {
  agent: VoiceAgent;
  startedAt: number;
}

export const NO_STEPS: RunSteps = {
  answer: "",
  model: null,
  thinking: "",
  thinkingFrom: 0,
  tools: [],
};

export interface RunFeed {
  read: () => RunActivity | null;
  subscribe: (listener: () => void) => () => void;
}

export type AnalysisAsk = Omit<VoiceAnalysisRequest, "session">;

const THINKING_KEPT = 1200;

function withTool(tools: RunTool[], tool: RunTool): RunTool[] {
  if (!tools.some(({ id }) => id === tool.id)) {
    return [...tools, tool];
  }
  return tools.map((known) =>
    known.id === tool.id
      ? { ...tool, title: tool.title === "" ? known.title : tool.title }
      : known
  );
}

export function stepped<Steps extends RunSteps>(
  activity: Steps,
  step: VoiceRunStep
): Steps {
  if (step.kind === "model") {
    return { ...activity, model: step.model };
  }
  if (step.kind === "thinking") {
    const grown = activity.thinking + step.text;
    const dropped = Math.max(0, grown.length - THINKING_KEPT);
    return {
      ...activity,
      thinking: grown.slice(dropped),
      thinkingFrom: activity.thinkingFrom + dropped,
    };
  }
  if (step.kind === "answer") {
    return { ...activity, answer: activity.answer + step.text };
  }
  const { act, id, state, title } = step;
  const tool = { act, id, state, title };
  return { ...activity, tools: withTool(activity.tools, tool) };
}

export class RunActivityStore implements RunFeed {
  #current: RunActivity | null = null;
  readonly #listeners = new Set<() => void>();

  readonly read = (): RunActivity | null => this.#current;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  begin(agent: VoiceAgent): void {
    this.#set({ ...NO_STEPS, agent, startedAt: Date.now() });
  }

  step(step: VoiceRunStep): void {
    if (this.#current) {
      this.#set(stepped(this.#current, step));
    }
  }

  end(): void {
    this.#set(null);
  }

  #set(next: RunActivity | null): void {
    this.#current = next;
    for (const listener of this.#listeners) {
      listener();
    }
  }
}

export async function streamAnalysis(request: {
  body: VoiceAnalysisRequest;
  onStep: (step: VoiceRunStep) => void;
}): Promise<VoiceSession> {
  const done: VoiceSession[] = [];
  await streamDevRoute({
    body: request.body,
    endpoint: ENDPOINTS.voiceAnalysis,
    onLine: (line) => {
      if (line.kind === "failed") {
        throw new DevRouteError(line.error, line.status);
      }
      if (line.kind === "step") {
        request.onStep(line.step);
        return;
      }
      done.push(line.session);
    },
    schema: voiceAnalysisLineSchema,
  });
  const [session] = done;
  if (session === undefined) {
    throw new DevRouteError(
      "The dev server stopped before the feedback was written.",
      502
    );
  }
  return session;
}
