import { deferred } from "../../../../deferred";
import type { HeardStream, StreamHearing } from "../../stream/mistral-stream";
import type { EngineProcess } from "./engine-process";

const SAMPLE_RATE = 16_000;
const LEAD_SILENCE = Buffer.alloc(SAMPLE_RATE);
const TAIL_SILENCE = Buffer.alloc(SAMPLE_RATE * 2);
const DONE_TIMEOUT_MS = 10_000;

export class SherpaStream implements HeardStream {
  readonly #id: string;
  readonly #engine: EngineProcess;
  readonly #onSettled: () => void;
  readonly #done = deferred<StreamHearing>();
  #text = "";
  #failure: string | null = null;
  #isSettled = false;

  constructor(engine: EngineProcess, id: string, onSettled: () => void) {
    this.#engine = engine;
    this.#id = id;
    this.#onSettled = onSettled;
    this.#send("open", LEAD_SILENCE);
  }

  get heard(): StreamHearing {
    return this.#failure === null
      ? { ok: true, text: this.#text }
      : { error: this.#failure, ok: false };
  }

  append(pcm: Buffer): void {
    if (pcm.length > 0) {
      this.#send("audio", pcm);
    }
  }

  async end(): Promise<StreamHearing> {
    this.#send("end", TAIL_SILENCE);
    const timer = setTimeout(() => {
      this.fail("The local model took too long to finish the sentence.");
    }, DONE_TIMEOUT_MS);
    const heard = await this.#done.promise;
    clearTimeout(timer);
    return heard;
  }

  close(): void {
    if (!this.#isSettled) {
      this.#send("end", Buffer.alloc(0));
      this.#settle({ ok: true, text: this.#text });
    }
  }

  hear(kind: "done" | "text", text: string): void {
    this.#text = text;
    if (kind === "done") {
      this.#settle({ ok: true, text });
    }
  }

  fail(error: string): void {
    this.#failure = error;
    this.#settle({ error, ok: false });
  }

  #send(kind: "audio" | "end" | "open", audio: Buffer): void {
    if (!this.#isSettled) {
      const message = { audio: audio.toString("base64"), id: this.#id, kind };
      this.#engine.send(JSON.stringify(message));
    }
  }

  #settle(hearing: StreamHearing): void {
    if (!this.#isSettled) {
      this.#isSettled = true;
      this.#onSettled();
      this.#done.resolve(hearing);
    }
  }
}
