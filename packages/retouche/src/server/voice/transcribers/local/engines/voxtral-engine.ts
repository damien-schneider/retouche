import { join } from "node:path";

import type {
  HeardStream,
  StreamSocketClass,
} from "../../stream/mistral-stream";
import {
  type EngineProcess,
  freePort,
  startProcess,
  watched,
} from "./engine-process";
import { VoxtralStream } from "./voxtral-stream";

const LISTENING = "listening on http";

export class VoxtralEngine {
  readonly #process: EngineProcess;
  readonly #url: string;
  readonly #Socket: StreamSocketClass;

  private constructor(
    engine: EngineProcess,
    options: { Socket: StreamSocketClass; port: number }
  ) {
    this.#process = engine;
    this.#Socket = options.Socket;
    this.#url = `ws://127.0.0.1:${options.port}/v1/realtime?intent=transcription`;
  }

  static async start(options: {
    audio: string;
    name: string;
    runtime: string;
    Socket: StreamSocketClass;
    weights: string;
  }): Promise<VoxtralEngine> {
    const port = await freePort();
    const server = watched(
      join(options.runtime, "llama-server"),
      [
        ["--model", options.weights],
        ["--mmproj", options.audio],
        ["--host", "127.0.0.1"],
        ["--port", String(port)],
        ["--n-gpu-layers", "99"],
        ["--ctx-size", "4096"],
        ["--parallel", "2"],
        ["--no-ui"],
      ].flat()
    );
    const engine = await startProcess({
      args: server.args,
      command: server.command,
      cwd: options.runtime,
      env: { ...server.env, PATH: process.env.PATH ?? "" },
      isReady: (line) => line.includes(LISTENING),
      name: options.name,
    });
    return new VoxtralEngine(engine, { port, Socket: options.Socket });
  }

  get exited(): Promise<string> {
    return this.#process.exited;
  }

  open(): HeardStream {
    return new VoxtralStream(this.#url, this.#Socket);
  }

  stop(): void {
    this.#process.stop();
  }
}
