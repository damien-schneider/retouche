import type {
  VoiceAnalysisPreview,
  VoiceFigureUpload,
  VoiceSession,
  VoiceShot,
} from "../../../../protocol";
import type { VoiceRunStep } from "../../../../voice/analysis-wire";
import type { MomentLog } from "../../record/pointing/moment-log";
import type { NotedElement, SpokenPassage } from "../../record/voice-recorder";
import type { SessionBackend } from "../session-backend";
import type { AnalysisAsk } from "./analysis-run";
import { CardChanges } from "./card-changes";
import { PassageQueue } from "./passage-queue";
import {
  draftSession,
  linkedMoments,
  mergeSession,
  newerSession,
  type SessionChange,
  type SessionDraft,
} from "./session-view";
import type { UnsentRecord } from "./voice-storage";

interface SyncHost {
  backend: SessionBackend;
  moments: () => MomentLog;
  onChange: () => void;
  onCreated: (id: string) => void;
  onRecorded: () => void;
  onSaved: (isSaved: boolean) => void;
  page: () => string;
}

/** A request typed about an element. */
interface TypedNote extends NotedElement {
  text: string;
}

interface UnsentShot {
  image: Blob;
  shot: VoiceShot;
}

export type SessionLoad = "failed" | "found" | "missing";

export class SessionSync {
  readonly #backend: SessionBackend;
  readonly #events: Omit<SyncHost, "backend">;
  readonly #queue: PassageQueue;
  readonly cards: CardChanges;
  #draft: SessionDraft | null = null;
  #id: string | null = null;
  #creating: Promise<string | null> | null = null;
  #server: VoiceSession | null = null;
  #unsentShots = new Map<string, UnsentShot>();
  #unsentEnd: { endedAt: number | null } | null = null;
  #failed = new Set<string>();
  #flushing: Promise<void> | null = null;
  #requests = 0;
  #pending = new Set<Promise<unknown>>();
  #aborter = new AbortController();

  constructor({ backend, ...events }: SyncHost) {
    this.#backend = backend;
    this.#events = events;
    this.cards = new CardChanges({
      onChange: events.onChange,
      post: async (change) => await this.post(change),
    });
    this.#queue = new PassageQueue({
      moments: events.moments,
      onSettled: () => {
        this.#events.onChange();
        void this.flush();
      },
      page: events.page,
    });
  }

  get id(): string | null {
    return this.#id;
  }

  get session(): VoiceSession | null {
    const base = this.#server ?? (this.#draft && draftSession(this.#draft));
    return (
      base &&
      mergeSession(base, {
        dismissing: this.cards.dismissing,
        moments: this.#events.moments().all,
        passages: this.#queue.all,
        restoring: this.cards.restoring,
      })
    );
  }

  get unsent(): UnsentRecord | null {
    const passages = this.#queue.unposted;
    const isCreated = this.#id !== null;
    if (passages.length === 0 && !(isCreated && this.#unsentEnd)) {
      return null;
    }
    const moments = this.#events.moments().all;
    return {
      draft: isCreated ? null : this.#draft,
      end: this.#unsentEnd,
      moments: linkedMoments(passages, moments, this.#server),
      passages,
    };
  }

  begin(draft: SessionDraft): void {
    this.reset();
    this.#draft = draft;
  }

  reset(): void {
    this.#aborter.abort();
    this.#aborter = new AbortController();
    this.#queue.clear();
    this.#draft = null;
    this.#id = null;
    this.#creating = null;
    this.#server = null;
    this.#unsentShots = new Map();
    this.#unsentEnd = null;
    this.#failed = new Set();
    this.cards.clear();
    this.#flushing = null;
    this.#pending = new Set();
  }

  async load(id: string): Promise<SessionLoad> {
    const { signal } = this.#aborter;
    try {
      const session = await this.#backend.read(id, signal);
      if (session === null) {
        return "missing";
      }
      if (signal.aborted) {
        return "failed";
      }
      this.#id = session.id;
      this.apply(session);
      return "found";
    } catch {
      return "failed";
    }
  }

  adopt({ draft, end, moments, passages }: UnsentRecord): void {
    this.#draft = draft;
    this.#unsentEnd = end;
    this.#events.moments().adopt(moments);
    this.#queue.adopt(passages);
  }

  apply(session: VoiceSession): void {
    this.#server = newerSession(this.#server, session);
    this.#events.onChange();
  }

  addPassage(spoken: SpokenPassage): void {
    this.#queue.add(spoken);
    this.#events.onChange();
  }

  /** Returns the id of the passage that says it. */
  addNote({ atMs, momentId, text }: TypedNote): string {
    const id = crypto.randomUUID();
    this.#queue.adopt([
      {
        endMs: atMs,
        id,
        momentIds: [momentId],
        page: this.#events.page(),
        startMs: atMs,
        text,
      },
    ]);
    this.#events.onChange();
    return id;
  }

  addShot(shot: VoiceShot, image: Blob): void {
    this.#unsentShots.set(shot.id, { image, shot });
    void this.#track(this.#upload(shot.id));
  }

  async flush(): Promise<void> {
    this.#requests++;
    if (this.#flushing) {
      await this.#flushing;
      return;
    }
    this.#flushing = this.#drain();
    try {
      await this.#flushing;
    } finally {
      this.#flushing = null;
    }
  }

  async finish(endedAt: number): Promise<void> {
    this.#queue.settleAll();
    this.#unsentEnd = { endedAt };
    await this.#resend();
    await Promise.allSettled(this.#pending);
  }

  resumed(): void {
    this.#unsentEnd = null;
    this.#saved("end", true);
    if (this.#server && this.#server.endedAt !== null) {
      this.#unsentEnd = { endedAt: null };
      void this.#track(this.#sendEnd());
    }
  }

  async retry(): Promise<void> {
    await this.#resend();
  }

  async post(request: SessionChange): Promise<VoiceSession | null> {
    const id = this.#id;
    if (id === null) {
      return null;
    }
    const save =
      request.kind === "record" || request.kind === "end" ? request.kind : null;
    return await this.#call(
      save,
      async (signal) => await this.#backend.change({ ...request, id }, signal)
    );
  }

  async analyze(
    ask: AnalysisAsk,
    onStep: (step: VoiceRunStep) => void
  ): Promise<VoiceSession | null> {
    const { signal } = this.#aborter;
    const { feedback } = this.#backend;
    const id = await this.#ensureId();
    if (feedback === null || id === null) {
      return null;
    }
    await this.#resend();
    if (this.#queue.ready.length > 0) {
      return null;
    }
    const session = await feedback.analyze({ ...ask, session: id }, onStep);
    if (!signal.aborted) {
      this.apply(session);
    }
    return session;
  }

  async preview(images: number): Promise<VoiceAnalysisPreview> {
    const { signal } = this.#aborter;
    const { feedback } = this.#backend;
    if (feedback === null) {
      throw new Error("No agent writes feedback on this page.");
    }
    await this.flush();
    if (this.#id === null) {
      throw new Error("Nothing is saved yet.");
    }
    return await feedback.preview({ images, session: this.#id }, signal);
  }

  async uploadFigure(
    upload: Omit<VoiceFigureUpload, "session">
  ): Promise<string | null> {
    const { feedback } = this.#backend;
    const sessionId = this.#id;
    const session =
      feedback === null || sessionId === null
        ? null
        : await this.#call(
            null,
            async (signal) =>
              await feedback.addFigure(
                { ...upload, session: sessionId },
                signal
              )
          );
    const item = session?.feedback.find(({ id }) => id === upload.feedback);
    return item?.figure ?? null;
  }

  async #resend(): Promise<void> {
    await this.flush();
    const failedShots = [...this.#unsentShots.keys()].filter((shotId) =>
      this.#failed.has(shotId)
    );
    await Promise.allSettled(
      failedShots.map(async (shotId) => {
        await this.#track(this.#upload(shotId));
      })
    );
    await this.#sendEnd();
  }

  async #drain(): Promise<void> {
    let posted: number;
    do {
      posted = this.#requests;
    } while ((await this.#postRecord()) && posted !== this.#requests);
  }

  async #postRecord(): Promise<boolean> {
    if (this.#queue.ready.length === 0 && this.#id === null) {
      return true;
    }
    if ((await this.#ensureId()) === null) {
      return false;
    }
    const passages = this.#queue.ready;
    const log = this.#events.moments();
    const moments = log.takeChanged(this.#queue.referencedMoments);
    if (passages.length === 0 && moments.length === 0) {
      return true;
    }
    const session = await this.post({ kind: "record", moments, passages });
    if (!session) {
      log.markChanged(moments);
      return false;
    }
    this.#queue.markPosted(passages);
    log.release(moments.map(({ id }) => id));
    this.#events.onRecorded();
    return true;
  }

  async #upload(shotId: string): Promise<void> {
    const unsent = this.#unsentShots.get(shotId);
    const id = this.#id;
    if (!unsent || id === null) {
      return;
    }
    const session = await this.#call(
      shotId,
      async (signal) =>
        await this.#backend.addShot({ ...unsent, session: id }, signal)
    );
    if (session) {
      this.#unsentShots.delete(shotId);
    }
  }

  async #sendEnd(): Promise<void> {
    const unsent = this.#unsentEnd;
    if (unsent === null) {
      return;
    }
    const session = await this.post({ endedAt: unsent.endedAt, kind: "end" });
    if (session && this.#unsentEnd === unsent) {
      this.#unsentEnd = null;
    }
  }

  async #ensureId(): Promise<string | null> {
    if (this.#id !== null) {
      return this.#id;
    }
    this.#creating ??= this.#create();
    const id = await this.#creating;
    if (id === null) {
      this.#creating = null;
    }
    return id;
  }

  async #create(): Promise<string | null> {
    const draft = this.#draft;
    if (!draft) {
      return null;
    }
    const session = await this.#call(
      "create",
      async (signal) =>
        await this.#backend.change({ ...draft, kind: "create" }, signal)
    );
    if (session) {
      this.#id = session.id;
      this.#events.onCreated(session.id);
      for (const shotId of this.#unsentShots.keys()) {
        void this.#track(this.#upload(shotId));
      }
    }
    return session?.id ?? null;
  }

  async #call(
    save: string | null,
    ask: (signal: AbortSignal) => Promise<VoiceSession>
  ): Promise<VoiceSession | null> {
    const { signal } = this.#aborter;
    try {
      const session = await ask(signal);
      if (signal.aborted) {
        return null;
      }
      this.apply(session);
      this.#saved(save, true);
      return session;
    } catch {
      if (!signal.aborted) {
        this.#saved(save, false);
      }
      return null;
    }
  }

  #saved(save: string | null, isSaved: boolean): void {
    if (save === null) {
      return;
    }
    if (isSaved) {
      this.#failed.delete(save);
    } else {
      this.#failed.add(save);
    }
    this.#events.onSaved(this.#failed.size === 0);
  }

  async #track(work: Promise<unknown>): Promise<void> {
    this.#pending.add(work);
    try {
      await work;
    } finally {
      this.#pending.delete(work);
    }
  }
}
