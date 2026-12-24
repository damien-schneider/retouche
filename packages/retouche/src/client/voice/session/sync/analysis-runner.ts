import type { VoiceAgent, VoiceSession } from "../../../../protocol";
import type { VoiceRunStep } from "../../../../voice/analysis-wire";
import type { VoiceAnalysis, VoicePreferences } from "../../voice";
import { AnalysisRefusedError } from "../session-backend";
import { type AnalysisAsk, RunActivityStore } from "./analysis-run";

interface AnalysisHost {
  analyze: (
    ask: AnalysisAsk,
    onStep: (step: VoiceRunStep) => void
  ) => Promise<VoiceSession | null>;
  hasNews: () => boolean;
  onState: (analysis: VoiceAnalysis) => void;
  settings: () => {
    agents: readonly VoiceAgent[];
    preferences: VoicePreferences;
  };
}

const LIVE_DELAY_MS = 1500;

function unreachableFor(agent: VoiceAgent): string {
  return `The dev server didn’t answer, so ${agent.name} couldn’t write feedback.`;
}

export class AnalysisRunner {
  readonly activity = new RunActivityStore();
  readonly #host: AnalysisHost;
  #running: symbol | null = null;
  #isQueued = false;
  #isPaused = false;
  #timer = 0;

  constructor(host: AnalysisHost) {
    this.#host = host;
  }

  schedule(): void {
    if (this.#isPaused) {
      return;
    }
    window.clearTimeout(this.#timer);
    this.#timer = window.setTimeout(() => {
      this.run();
    }, LIVE_DELAY_MS);
  }

  run(): void {
    window.clearTimeout(this.#timer);
    this.#isPaused = false;
    const agent = this.#agent();
    if (!agent) {
      return;
    }
    if (this.#running) {
      this.#isQueued = true;
      return;
    }
    void this.#start(agent);
  }

  forget(): void {
    window.clearTimeout(this.#timer);
    this.#isPaused = false;
    this.#isQueued = false;
    this.#running = null;
    this.#host.onState({ kind: "idle" });
    this.activity.end();
  }

  #agent(): VoiceAgent | null {
    const { agents, preferences } = this.#host.settings();
    return agents.find(({ id }) => id === preferences.agent) ?? null;
  }

  async #start(agent: VoiceAgent): Promise<void> {
    const running = Symbol("analysis");
    this.#running = running;
    this.#host.onState({ agent, kind: "running" });
    this.activity.begin(agent);
    const { agentSettings, images } = this.#host.settings().preferences;
    const settings = agentSettings[agent.id] ?? {};
    const ask = { agent: agent.id, images, settings };
    let outcome: VoiceAnalysis;
    try {
      const session = await this.#host.analyze(ask, (step) => {
        if (this.#running === running) {
          this.activity.step(step);
        }
      });
      const error = session?.analysis.error ?? null;
      outcome =
        error === null ? { kind: "idle" } : { agent, error, kind: "failed" };
    } catch (error) {
      outcome = {
        agent,
        error:
          error instanceof AnalysisRefusedError
            ? error.message
            : unreachableFor(agent),
        kind: "failed",
      };
    }
    if (this.#running !== running) {
      return;
    }
    this.#running = null;
    this.#isPaused = outcome.kind === "failed";
    const next = this.#isQueued && !this.#isPaused ? this.#agent() : null;
    this.#isQueued = false;
    if (next && this.#host.hasNews()) {
      void this.#start(next);
      return;
    }
    this.#host.onState(outcome);
    this.activity.end();
  }
}
