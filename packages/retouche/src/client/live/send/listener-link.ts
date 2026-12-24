import { z } from "zod";

import {
  readStored,
  removeStored,
  type StoredPreference,
  writeStored,
} from "../../shell/stored-preference";
import type { LiveListener, LiveListenerProblem } from "../live";
import { LiveSender, type RecordingSource } from "./live-sender";
import { listenerReceiver, pairWithListener, ReceiverError } from "./receiver";

interface LinkHost {
  onChange: (listener: LiveListener) => void;
  openId: () => string | null;
  source: RecordingSource;
}

const TOKEN: StoredPreference<string | null> = {
  fallback: null,
  key: "retouche-live-listener",
  kind: "session",
  schema: z.string().min(1).nullable(),
};

const POLL_MS = 3000;
// One lost request can be the line. Two in a row, with a wait between them, is a listener that stopped.
const LOST_IN_A_ROW = 2;

// Another server on the port answers 404, and nothing at all when the browser may not reach it.
function isRefusedCode({ status }: ReceiverError): boolean {
  return status !== null && status >= 400 && status < 500 && status !== 404;
}

/** The recordings' way to `retouche listen` on this computer. Silent until the person connects it. */
export class ListenerLink {
  readonly #host: LinkHost;
  #aborter = new AbortController();
  #lost = 0;
  #pollTimer = 0;
  #sender: LiveSender | null = null;

  constructor(host: LinkHost) {
    this.#host = host;
  }

  async connect(code: string): Promise<void> {
    this.disconnect();
    const { signal } = this.#aborter;
    this.#host.onChange({ kind: "connecting" });
    try {
      const token = await pairWithListener(code, signal);
      if (!signal.aborted) {
        writeStored(TOKEN, token);
        this.#follow(token);
      }
    } catch (error) {
      if (signal.aborted) {
        return;
      }
      const isWrongCode =
        error instanceof ReceiverError && isRefusedCode(error);
      this.#host.onChange({
        kind: "off",
        problem: isWrongCode ? "wrong-code" : "unreachable",
      });
    }
  }

  /** Goes on with the listener this tab was connected to before it loaded this page. */
  resume(): void {
    const token = readStored(TOKEN);
    if (token !== null) {
      this.#follow(token);
    }
  }

  send(id: string): void {
    this.#sender?.send(id);
  }

  retry(): void {
    this.#sender?.retry();
  }

  disconnect(): void {
    this.#leave(null);
  }

  /** Stops for this page only: the next one in this tab resumes. */
  close(): void {
    this.#aborter.abort();
    this.#aborter = new AbortController();
    window.clearInterval(this.#pollTimer);
    this.#sender?.close();
    this.#sender = null;
  }

  #leave(problem: LiveListenerProblem | null): void {
    this.close();
    removeStored(TOKEN);
    this.#host.onChange({ kind: "off", problem });
  }

  #follow(token: string): void {
    this.#lost = 0;
    this.#sender = new LiveSender(listenerReceiver(token), this.#host.source, {
      onFailed: (error) => {
        this.#failed(error);
      },
      onReceipt: ({ hasAgent }) => {
        this.#lost = 0;
        this.#connected(hasAgent === true);
      },
      onUpload: () => {
        // The listener's state says it all: connected, or gone.
      },
    });
    this.#connected(false);
    this.#sendOpen();
    this.#pollTimer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        this.#sendOpen();
      }
    }, POLL_MS);
  }

  #sendOpen(): void {
    const id = this.#host.openId();
    if (id !== null) {
      this.send(id);
    }
  }

  #connected(hasAgent: boolean): void {
    this.#host.onChange({ hasAgent, kind: "connected" });
  }

  #failed({ status }: ReceiverError): void {
    this.#lost = status === null ? this.#lost + 1 : 0;
    if (this.#lost === LOST_IN_A_ROW || status === 401 || status === 403) {
      this.#leave("gone");
    }
  }
}
