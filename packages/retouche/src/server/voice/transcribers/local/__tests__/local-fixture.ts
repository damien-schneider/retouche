import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { vi } from "vitest";
import { z } from "zod";

import { deferred } from "../../../../deferred";
import {
  APPLE_SILICON_TIERS,
  LLAMA_FOLDER,
  type LocalTier,
} from "../local-catalog";

const FAKE_RECOGNIZER = `
const { writeFileSync } = require("node:fs");
writeFileSync(process.env.RETOUCHE_SPEECH_MODEL + "/pid", String(process.pid));
const said = (samples) => samples.filter((x) => x !== 0).map((x) => String.fromCharCode(Math.round(x * 32768))).join("");
class OnlineRecognizer {
  createStream() {
    return { samples: [], acceptWaveform({ samples }) { this.samples.push(...samples); }, inputFinished() {} };
  }
  isReady() { return false; }
  decode() {}
  getResult(stream) { return { text: said(stream.samples) }; }
}
module.exports = { OnlineRecognizer };
`;

const FAKE_LLAMA = `#!/usr/bin/env node
const { writeFileSync } = require("node:fs");
writeFileSync(__dirname + "/args", JSON.stringify(process.argv.slice(2)));
const port = process.argv[process.argv.indexOf("--port") + 1];
console.error("main: server is listening on http://127.0.0.1:" + port);
setInterval(() => {}, 1000);
`;

export function onAppleSilicon(): () => void {
  const { arch, platform } = process;
  Object.defineProperty(process, "platform", { value: "darwin" });
  Object.defineProperty(process, "arch", { value: "arm64" });
  return () => {
    Object.defineProperty(process, "platform", { value: platform });
    Object.defineProperty(process, "arch", { value: arch });
  };
}

export function localTier(id: LocalTier["id"]): LocalTier {
  const tier = APPLE_SILICON_TIERS.find((each) => each.id === id);
  if (tier === undefined) {
    throw new Error(`No tier ${id}`);
  }
  return tier;
}

export function seedTier(folder: string, id: LocalTier["id"]): void {
  for (const part of localTier(id).parts) {
    const path = join(folder, part.path);
    if (part.isArchive) {
      mkdirSync(path, { recursive: true });
    } else {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, "weights");
    }
  }
  if (id === "local-small") {
    const recognizer = join(
      folder,
      "sherpa-node",
      "node_modules",
      "sherpa-onnx-node"
    );
    writeFileSync(join(recognizer, "index.js"), FAKE_RECOGNIZER);
  } else {
    const server = join(folder, LLAMA_FOLDER, "llama-server");
    writeFileSync(server, FAKE_LLAMA);
    chmodSync(server, 0o755);
  }
}

export function spokenPcm(words: string): string {
  const pcm = Buffer.alloc(words.length * 2);
  for (let index = 0; index < words.length; index++) {
    pcm.writeInt16LE(words.codePointAt(index) ?? 0, index * 2);
  }
  return pcm.toString("base64");
}

const sentSchema = z.object({ audio: z.string().optional(), type: z.string() });

const voxtral = { sockets: new Array<FakeVoxtralSocket>() };

export class FakeVoxtralSocket extends EventTarget {
  readonly url: string;
  readonly ready: Promise<null>;
  isClosed = false;
  #heard = "";

  constructor(url: string) {
    super();
    this.url = url;
    voxtral.sockets.push(this);
    const { promise, resolve } = deferred<null>();
    this.ready = promise;
    setTimeout(() => {
      this.#reply({ type: "session.created" });
      resolve(null);
    }, 0);
  }

  send(data: string): void {
    const { audio, type } = sentSchema.parse(JSON.parse(data));
    if (type === "input_audio_buffer.append") {
      const delta = Buffer.from(audio ?? "", "base64").toString("utf-8");
      this.#heard += delta;
      queueMicrotask(() => {
        this.#reply({
          delta,
          type: "conversation.item.input_audio_transcription.delta",
        });
      });
    }
    if (type === "input_audio_buffer.commit") {
      queueMicrotask(() => {
        this.#reply({
          transcript: this.#heard,
          type: "conversation.item.input_audio_transcription.completed",
        });
      });
    }
  }

  close(): void {
    if (!this.isClosed) {
      this.isClosed = true;
      this.dispatchEvent(new Event("close"));
    }
  }

  #reply(event: Record<string, string>): void {
    if (!this.isClosed) {
      this.dispatchEvent(
        new MessageEvent("message", { data: JSON.stringify(event) })
      );
    }
  }
}

export function fakeVoxtral(): void {
  voxtral.sockets = [];
  vi.stubGlobal("WebSocket", FakeVoxtralSocket);
}

export function lastVoxtral(): FakeVoxtralSocket {
  const socket = voxtral.sockets.at(-1);
  if (socket === undefined) {
    throw new Error("No stream was opened");
  }
  return socket;
}
