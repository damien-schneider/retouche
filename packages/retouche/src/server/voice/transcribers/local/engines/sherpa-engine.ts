import { randomUUID } from "node:crypto";

import { z } from "zod";

import type { HeardStream } from "../../stream/mistral-stream";
import { type EngineProcess, startProcess } from "./engine-process";
import { SherpaStream } from "./sherpa-stream";

const SAMPLE_RATE = 16_000;

const CHILD = `
const sherpa = require("sherpa-onnx-node");
const path = require("node:path");
const file = (name) => path.join(process.env.RETOUCHE_SPEECH_MODEL, name);
const recognizer = new sherpa.OnlineRecognizer({
  decodingMethod: "greedy_search",
  enableEndpoint: 0,
  featConfig: { featureDim: 80, sampleRate: ${SAMPLE_RATE} },
  modelConfig: {
    debug: 0,
    numThreads: 4,
    provider: "cpu",
    tokens: file("tokens.txt"),
    transducer: {
      decoder: file("decoder.int8.onnx"),
      encoder: file("encoder.int8.onnx"),
      joiner: file("joiner.int8.onnx"),
    },
  },
});
const streams = new Map();
const say = (message) => process.stdout.write(JSON.stringify(message) + "\\n");
const heard = (stream) => {
  while (recognizer.isReady(stream)) recognizer.decode(stream);
  return recognizer.getResult(stream).text.trim();
};
const samplesOf = (audio) => {
  const pcm = Buffer.from(audio, "base64");
  const samples = new Float32Array(pcm.length >> 1);
  for (let i = 0; i < samples.length; i++) samples[i] = pcm.readInt16LE(i * 2) / 32768;
  return samples;
};
require("node:readline").createInterface({ input: process.stdin }).on("line", (line) => {
  const { audio, id, kind } = JSON.parse(line);
  if (kind === "open") streams.set(id, recognizer.createStream());
  const stream = streams.get(id);
  if (stream === undefined) return;
  if (audio) stream.acceptWaveform({ sampleRate: ${SAMPLE_RATE}, samples: samplesOf(audio) });
  if (kind === "end") {
    stream.inputFinished();
    say({ id, kind: "done", text: heard(stream) });
    streams.delete(id);
  } else {
    say({ id, kind: "text", text: heard(stream) });
  }
});
process.stdin.on("end", () => process.exit(0));
say({ kind: "ready" });
`;

const childLineSchema = z.object({
  id: z.string(),
  kind: z.enum(["text", "done"]),
  text: z.string(),
});

function readLine(line: string): z.infer<typeof childLineSchema> | null {
  try {
    const parsed = childLineSchema.safeParse(JSON.parse(line));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export class SherpaEngine {
  readonly #process: EngineProcess;
  readonly #streams = new Map<string, SherpaStream>();

  private constructor(engine: EngineProcess) {
    this.#process = engine;
    engine.onLine((line) => {
      const said = readLine(line);
      const stream = said === null ? undefined : this.#streams.get(said.id);
      if (said !== null && stream !== undefined) {
        stream.hear(said.kind, said.text);
      }
    });
    void (async () => {
      const why = await engine.exited;
      for (const stream of this.#streams.values()) {
        stream.fail(why);
      }
    })();
  }

  static async start(options: {
    model: string;
    runtime: string;
  }): Promise<SherpaEngine> {
    const engine = await startProcess({
      args: ["-e", CHILD],
      command: process.execPath,
      cwd: options.runtime,
      env: {
        PATH: process.env.PATH ?? "",
        RETOUCHE_SPEECH_MODEL: options.model,
      },
      isReady: (line) => line === JSON.stringify({ kind: "ready" }),
      name: "Local small",
    });
    return new SherpaEngine(engine);
  }

  get exited(): Promise<string> {
    return this.#process.exited;
  }

  open(): HeardStream {
    const id = randomUUID();
    const stream = new SherpaStream(this.#process, id, () => {
      this.#streams.delete(id);
    });
    this.#streams.set(id, stream);
    return stream;
  }

  stop(): void {
    this.#process.stop();
  }
}
