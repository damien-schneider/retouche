import type { LiveCode } from "../../../live/live-protocol";
import type { VoiceSession, VoiceSessionSummary } from "../../../protocol";
import { sessionSummary } from "../../../voice/session/session-summary";
import type {
  SourceContext,
  SpeechSource,
} from "../../voice/record/speech/speech-source";
import { throughOutage } from "../../voice/record/speech/transcriber/through-outage";
import { TranscriberSource } from "../../voice/record/speech/transcriber/transcriber-source";
import type { SessionLoad } from "../../voice/session/sync/session-sync";
import {
  readStoredSession,
  sessionSlot,
  storeSession,
} from "../../voice/session/sync/voice-storage";
import { VoiceController } from "../../voice/session/voice-controller";
import type { VoiceSettings } from "../../voice/session/voice-host";
import type { LiveListener, LiveUpload } from "../live";
import { ListenerLink } from "../send/listener-link";
import { LiveSender, type RecordingSource } from "../send/live-sender";
import { markedSource } from "../send/marked-source";
import {
  elementCode,
  type Receiver,
  routeReceiver,
  sendClip,
} from "../send/receiver";
import { LiveStorage } from "../storage/live-storage";
import { liveFile, liveFileName, saveFile } from "./live-file";
import { LIVE_PAGE, stampsOf } from "./page/live-page";

export interface StudioState {
  listener: LiveListener;
  saved: readonly VoiceSessionSummary[] | "unreadable" | null;
  upload: LiveUpload | null;
}

const LIVE_SLOT = sessionSlot("retouche-live");

// The element's own code, and the nearest around it.
const SHOWN_PLACES = 2;

/** The recordings of this browser: the open one, those saved before, and who receives them. */
export class LiveStudio {
  readonly controller: VoiceController;
  readonly #link: ListenerLink;
  readonly #listeners = new Set<() => void>();
  readonly #storage: LiveStorage;
  /** What leaves the page. */
  readonly #sent: RecordingSource;
  #route: Receiver | null = null;
  #sender: LiveSender | null = null;
  #state: StudioState = {
    listener: { kind: "off", problem: null },
    saved: null,
    upload: null,
  };

  constructor(settings: VoiceSettings) {
    this.#storage = new LiveStorage({
      openId: () => readStoredSession(LIVE_SLOT)?.id ?? null,
      onRemoved: (id) => {
        this.#forget(id);
      },
      onWritten: (session) => {
        this.#written(session);
      },
    });
    this.#sent = markedSource(this.#storage);
    this.controller = new VoiceController(settings, {
      backend: this.#storage,
      page: LIVE_PAGE,
      slot: LIVE_SLOT,
      transcribe: (context) => this.#transcribed(context),
    });
    this.#link = new ListenerLink({
      onChange: (listener) => {
        this.#set({ listener });
      },
      openId: () => this.#openId(),
      source: this.#sent,
    });
  }

  readonly read = (): StudioState => this.#state;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  /** Takes over from the page that loaded before this one in the tab. */
  attach(): void {
    this.controller.attach();
    this.#link.resume();
    void this.#restore();
    void this.#list();
  }

  /** The microphone closes at once. What was said is still written, and the session ends there. */
  detach(): void {
    this.controller.actions.stop();
    this.controller.dispose();
    this.#link.close();
  }

  /** Sends to the app's route until the returned function is called. */
  sendTo(path: string): () => void {
    const route = routeReceiver(path);
    const sender = new LiveSender(route, this.#sent, {
      onFailed: () => {
        // The route may accept the person later: the sender keeps trying.
      },
      onReceipt: () => {
        // The route can't know whether an agent reads it.
      },
      onUpload: (upload) => {
        this.#set({ upload });
      },
    });
    this.#route = route;
    this.#sender = sender;
    this.#set({ upload: "sent" });
    this.#sendOpen();
    return () => {
      sender.close();
      this.#route = null;
      this.#sender = null;
      this.#set({ upload: null });
    };
  }

  /** Adds a typed request about `element`, and returns the id it has in the open session. */
  readonly write = (element: Element, text: string): string => {
    const id = this.controller.write(element, text);
    if (this.#sender !== null) {
      this.#set({ upload: "sending" });
    }
    return id;
  };

  readonly readCode = async (
    element: Element,
    signal: AbortSignal
  ): Promise<LiveCode> =>
    this.#route === null
      ? { places: null }
      : await elementCode(
          this.#route,
          stampsOf(element).slice(0, SHOWN_PLACES),
          signal
        );

  readonly connect = async (code: string): Promise<void> => {
    await this.#link.connect(code);
  };

  readonly disconnect = (): void => {
    this.#link.disconnect();
  };

  readonly newSession = (): void => {
    void this.controller.drop();
  };

  /** Shows a saved session in place of the open one, which stays as it is when the other can't be read. */
  readonly open = async (id: string): Promise<SessionLoad> => {
    const found = await this.#find(id);
    if (found !== "found") {
      return found;
    }
    await this.controller.drop();
    const opened = {
      beatAt: Date.now(),
      elapsedMs: 0,
      id,
      isHandedOver: false,
      isRecording: false,
      unsent: null,
    };
    const shown = await this.controller.show(opened);
    if (shown === "found") {
      storeSession(opened, LIVE_SLOT);
      this.#sendOpen();
    }
    return shown;
  };

  readonly retry = (): void => {
    this.controller.actions.retrySync();
    this.#sender?.retry();
    this.#link.retry();
    this.#listAgain();
  };

  readonly download = async (id: string): Promise<void> => {
    const session = await this.#sent.read(id);
    if (session === null) {
      throw new Error("This session is no longer in the browser.");
    }
    saveFile(
      await liveFile(session, this.#sent),
      liveFileName(session.startedAt)
    );
  };

  readonly remove = async (id: string): Promise<void> => {
    if (id === this.#openId()) {
      await this.controller.drop();
    }
    await this.#storage.remove(id);
  };

  async #find(id: string): Promise<SessionLoad> {
    try {
      if ((await this.#storage.read(id)) !== null) {
        return "found";
      }
    } catch {
      return "failed";
    }
    this.#forget(id);
    return "missing";
  }

  // Another tab may have deleted it, or its days are over.
  #forget(id: string): void {
    this.#setSaved((saved) => saved.filter((each) => each.id !== id));
  }

  // Keeps its own hold of the route: the last clip is still sent once the recorder is gone.
  #transcribed(context: SourceContext): SpeechSource {
    const route = this.#route;
    return new TranscriberSource(context, async (clip, signal) => {
      if (route === null) {
        throw new Error("No route transcribes for this page.");
      }
      return await throughOutage(
        async () => await sendClip(route, clip, signal),
        signal
      );
    });
  }

  // A new recording has an empty id until its first words are stored.
  #openId(): string | null {
    const id = this.controller.read().session?.id ?? "";
    return id === "" ? null : id;
  }

  #sendOpen(): void {
    const id = this.#openId();
    if (id !== null) {
      this.#sender?.send(id);
      this.#link.send(id);
    }
  }

  // What the last page stored just before it went may never have left.
  async #restore(): Promise<void> {
    await this.controller.restore();
    this.#sendOpen();
  }

  async #list(): Promise<void> {
    this.#set({ saved: null });
    try {
      const sessions = await this.#storage.list();
      this.#set({ saved: sessions.map(sessionSummary) });
    } catch {
      this.#set({ saved: "unreadable" });
    }
  }

  #listAgain(): void {
    if (this.#state.saved === "unreadable") {
      void this.#list();
    }
  }

  #written(session: VoiceSession): void {
    // The storage answers again.
    this.#listAgain();
    this.#setSaved((saved) =>
      [
        sessionSummary(session),
        ...saved.filter(({ id }) => id !== session.id),
      ].toSorted((first, second) => second.startedAt - first.startedAt)
    );
    this.#sender?.send(session.id);
    this.#link.send(session.id);
  }

  // A write that comes before the list is in it: the browser runs them in order.
  #setSaved(
    change: (
      saved: readonly VoiceSessionSummary[]
    ) => readonly VoiceSessionSummary[]
  ): void {
    const { saved } = this.#state;
    if (saved !== null && saved !== "unreadable") {
      this.#set({ saved: change(saved) });
    }
  }

  #set(next: Partial<StudioState>): void {
    this.#state = { ...this.#state, ...next };
    for (const listener of this.#listeners) {
      listener();
    }
  }
}
