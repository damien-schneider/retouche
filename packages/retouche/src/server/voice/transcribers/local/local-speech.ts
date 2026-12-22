import { join } from "node:path";

import type { ListedTranscriber, LocalModel } from "../../../../protocol";
import { failure, type RouteOutcome } from "../../../json-response";
import type { RouteEnv } from "../../../options";
import { userDataFolder } from "../../user-folders";
import {
  type HeardStream,
  NO_SOCKET,
  socketClass,
} from "../stream/mistral-stream";
import { SherpaEngine } from "./engines/sherpa-engine";
import { VoxtralEngine } from "./engines/voxtral-engine";
import {
  hostTiers,
  LLAMA_FOLDER,
  type LocalTier,
  SHERPA_RUNTIME,
  VOXTRAL_AUDIO,
} from "./local-catalog";
import { ModelDownloads } from "./model-downloads";

const IDLE_MS = 5 * 60_000;
const SAMPLE_RATE = 16_000;

type Engine = SherpaEngine | VoxtralEngine;

interface Running {
  engine: Promise<Engine>;
  id: LocalModel;
  idle: NodeJS.Timeout | null;
  users: number;
}

async function engineOf(running: Running): Promise<Engine | null> {
  try {
    return await running.engine;
  } catch {
    return null;
  }
}

export class LocalSpeech {
  readonly downloads: ModelDownloads;
  #running: Running | null = null;

  constructor(folder: string, tiers: readonly LocalTier[]) {
    this.downloads = new ModelDownloads(folder, tiers);
  }

  static forHost(env: RouteEnv): LocalSpeech | null {
    const folder = userDataFolder(env);
    return folder === null
      ? null
      : new LocalSpeech(join(folder, "local-speech"), hostTiers());
  }

  async listed(): Promise<ListedTranscriber[]> {
    return await this.downloads.listed();
  }

  /** Follows the download of `tier`, refused when this runtime could never run it. */
  download(tier: LocalTier): RouteOutcome<ReadableStream<Uint8Array>> {
    return tier.engine === "voxtral" && socketClass() === null
      ? failure(NO_SOCKET, 501)
      : this.downloads.follow(tier);
  }

  async open(
    id: LocalModel,
    sampleRate: number
  ): Promise<RouteOutcome<HeardStream>> {
    const tier = this.downloads.tier(id);
    if (tier === null) {
      return failure("This computer can’t run local speech models.", 400);
    }
    const missing = await this.downloads.missing(tier);
    if (missing.length > 0) {
      return failure(`Download ${tier.name} first, under Listening.`, 400);
    }
    if (sampleRate !== SAMPLE_RATE) {
      return failure("Local speech models hear 16 kHz audio only.", 400);
    }
    const running = this.#runningFor(tier);
    try {
      const engine = await running.engine;
      return { ok: true, value: this.#held(running, engine.open()) };
    } catch (error) {
      this.stop(tier.id);
      const reason = error instanceof Error ? error.message : String(error);
      return failure(`${tier.name} couldn’t start: ${reason}`, 502);
    }
  }

  // Starts the engine without waiting for it; unused, it stops like any idle one.
  // It never replaces an engine still hearing a sentence.
  async warm(tier: LocalTier): Promise<void> {
    const missing = await this.downloads.missing(tier);
    const isBusy = (this.#running?.users ?? 0) > 0;
    if (missing.length === 0 && !isBusy) {
      this.#idleWhenUnused(this.#runningFor(tier));
    }
  }

  stop(id: LocalModel): void {
    const running = this.#running;
    if (running?.id === id) {
      this.#running = null;
      clearTimeout(running.idle ?? undefined);
      void (async () => {
        const engine = await engineOf(running);
        engine?.stop();
      })();
    }
  }

  #runningFor(tier: LocalTier): Running {
    if (this.#running?.id === tier.id) {
      clearTimeout(this.#running.idle ?? undefined);
      return this.#running;
    }
    if (this.#running !== null) {
      this.stop(this.#running.id);
    }
    const running: Running = {
      engine: this.#start(tier),
      id: tier.id,
      idle: null,
      users: 0,
    };
    this.#running = running;
    void (async () => {
      const engine = await engineOf(running);
      await engine?.exited;
      if (this.#running === running) {
        this.#running = null;
      }
    })();
    return running;
  }

  async #start(tier: LocalTier): Promise<Engine> {
    const at = (relative: string) => this.downloads.path(relative);
    if (tier.engine === "sherpa") {
      return await SherpaEngine.start({
        model: at(tier.weights),
        runtime: at(SHERPA_RUNTIME),
      });
    }
    const Socket = socketClass();
    if (Socket === null) {
      throw new Error(NO_SOCKET);
    }
    return await VoxtralEngine.start({
      audio: at(VOXTRAL_AUDIO),
      name: tier.name,
      runtime: at(LLAMA_FOLDER),
      Socket,
      weights: at(tier.weights),
    });
  }

  #held(running: Running, stream: HeardStream): HeardStream {
    // Warming an engine that still starts for this sentence leaves its timer behind.
    clearTimeout(running.idle ?? undefined);
    running.users += 1;
    let isHeld = true;
    return {
      append: (pcm) => {
        stream.append(pcm);
      },
      close: () => {
        stream.close();
        if (isHeld) {
          isHeld = false;
          running.users -= 1;
          this.#idleWhenUnused(running);
        }
      },
      end: async () => await stream.end(),
      get heard() {
        return stream.heard;
      },
    };
  }

  #idleWhenUnused(running: Running): void {
    if (running.users === 0 && this.#running === running) {
      running.idle = setTimeout(() => {
        this.stop(running.id);
      }, IDLE_MS).unref();
    }
  }
}
