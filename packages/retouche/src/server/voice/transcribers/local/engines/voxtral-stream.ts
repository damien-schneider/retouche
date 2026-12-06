import { z } from "zod";

import { deferred } from "../../../../deferred";
import type {
  HeardStream,
  StreamHearing,
  StreamSocketClass,
} from "../../stream/mistral-stream";

const CHUNK_BYTES = 16_000 * 2 * 0.08;
const DONE_TIMEOUT_MS = 10_000;

const messageSchema = z.object({ data: z.string() });

const eventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("session.created") }),
  z.object({
    delta: z.string(),
    type: z.literal("conversation.item.input_audio_transcription.delta"),
  }),
  z.object({
    transcript: z.string(),
    type: z.literal("conversation.item.input_audio_transcription.completed"),
  }),
  z.object({
    error: z.object({ message: z.string() }).optional(),
    type: z.literal("error"),
  }),
]);

type VoxtralEvent = z.infer<typeof eventSchema>;

function parseEvent(event: Event): VoxtralEvent | null {
  const message = messageSchema.safeParse(event);
  if (!message.success) {
    return null;
  }
  try {
    const parsed = eventSchema.safeParse(JSON.parse(message.data.data));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export class VoxtralStream implements HeardStream {
  readonly #socket: InstanceType<StreamSocketClass>;
  readonly #done = deferred<StreamHearing>();
  #queued: string[] | null = [];
  #text = "";
  #failure: string | null = null;
  #isSettled = false;

  constructor(url: string, Socket: StreamSocketClass) {
    this.#socket = new Socket(url, { headers: {} });
    this.#socket.addEventListener("message", (event) => {
      this.#hear(parseEvent(event));
    });
    this.#socket.addEventListener("close", () => {
      this.#fail("The local model closed the stream.");
    });
  }

  get heard(): StreamHearing {
    return this.#failure === null
      ? { ok: true, text: this.#text }
      : { error: this.#failure, ok: false };
  }

  append(pcm: Buffer): void {
    for (let start = 0; start < pcm.length; start += CHUNK_BYTES) {
      const audio = pcm.subarray(start, start + CHUNK_BYTES).toString("base64");
      this.#send({ audio, type: "input_audio_buffer.append" });
    }
  }

  async end(): Promise<StreamHearing> {
    this.#send({ final: true, type: "input_audio_buffer.commit" });
    const timer = setTimeout(() => {
      this.#fail("The local model took too long to finish the sentence.");
    }, DONE_TIMEOUT_MS);
    const heard = await this.#done.promise;
    clearTimeout(timer);
    return heard;
  }

  close(): void {
    this.#settle({ ok: true, text: this.#text });
  }

  #send(message: Record<string, boolean | string>): void {
    if (this.#isSettled) {
      return;
    }
    const data = JSON.stringify(message);
    if (this.#queued === null) {
      this.#socket.send(data);
    } else {
      this.#queued.push(data);
    }
  }

  #hear(event: VoxtralEvent | null): void {
    if (event?.type === "session.created") {
      const queued = this.#queued ?? [];
      this.#queued = null;
      for (const data of queued) {
        this.#socket.send(data);
      }
    } else if (
      event?.type === "conversation.item.input_audio_transcription.delta"
    ) {
      this.#text += event.delta;
    } else if (
      event?.type === "conversation.item.input_audio_transcription.completed"
    ) {
      this.#text = event.transcript.trim();
      this.#settle({ ok: true, text: this.#text });
    } else if (event?.type === "error") {
      this.#fail(
        `The local model failed: ${event.error?.message ?? "no reason given"}`
      );
    }
  }

  #fail(error: string): void {
    if (!this.#isSettled) {
      this.#failure = error;
    }
    this.#settle({ error, ok: false });
  }

  #settle(hearing: StreamHearing): void {
    if (this.#isSettled) {
      return;
    }
    this.#isSettled = true;
    this.#done.resolve(hearing);
    this.#socket.close();
  }
}
