import {
  ENDPOINTS,
  type VoiceAnalysisPreview,
  type VoiceFigureUpload,
  type VoiceSession,
  type VoiceShot,
  voiceAnalysisPreviewSchema,
  voiceSessionSchema,
} from "../../../../protocol";
import type { VoiceRunStep } from "../../../../voice/analysis-wire";
import { callDevRoute, DevRouteError } from "../../../route/dev-route";
import type { MomentLog } from "../../record/pointing/moment-log";
import type { SpokenPassage } from "../../record/voice-recorder";
import { type AnalysisAsk, streamAnalysis } from "./analysis-run";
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

interface SyncEvents {
  moments: () => MomentLog;
  onChange: () => void;
  onCreated: (id: string) => void;
  onRecorded: () => void;
  onSaved: (isSaved: boolean) => void;
}

interface SessionCall {
  body: object;
  endpoint: string;
  save: string | null;
  signal: AbortSignal;
}

interface UnsentShot {
  image: string;
  shot: VoiceShot;
}

export type SessionLoad = "failed" | "found" | "missing";

export class SessionSync {
  readonly #events: SyncEvents;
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

  constructor(events: SyncEvents) {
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
      const session = await callDevRoute({
        endpoint: ENDPOINTS.voiceSession,
        schema: voiceSessionSchema,
        search: new URLSearchParams({ id }),
        signal,
      });
      if (signal.aborted) {
        return "failed";
      }
      this.#id = session.id;
      this.apply(session);
      return "found";
    } catch (error) {
      const isMissing = error instanceof DevRouteError && error.status === 404;
      return isMissing ? "missing" : "failed";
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

  addShot(shot: VoiceShot, image: string): void {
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
    const { signal } = this.#aborter;
    const id = this.#id;
    if (id === null || signal.aborted) {
      return null;
    }
    return await this.#call({
      body: { ...request, id },
      endpoint: ENDPOINTS.voiceSession,
      save:
        request.kind === "record" || request.kind === "end"
          ? request.kind
          : null,
      signal,
    });
  }

  async analyze(
    ask: AnalysisAsk,
    onStep: (step: VoiceRunStep) => void
  ): Promise<VoiceSession | null> {
    const { signal } = this.#aborter;
    const id = await this.#ensureId();
    if (id === null) {
      return null;
    }
    await this.#resend();
    if (this.#queue.ready.length > 0) {
      return null;
    }
    const session = await streamAnalysis({
      body: { ...ask, session: id },
      onStep,
    });
    if (!signal.aborted) {
      this.apply(session);
    }
    return session;
  }

  async preview(images: number): Promise<VoiceAnalysisPreview> {
    const { signal } = this.#aborter;
    await this.flush();
    if (this.#id === null) {
      throw new Error("Nothing is saved yet.");
    }
    return await callDevRoute({
      endpoint: ENDPOINTS.voiceAnalysis,
      schema: voiceAnalysisPreviewSchema,
      search: new URLSearchParams({
        images: String(images),
        session: this.#id,
      }),
      signal,
    });
  }

  async uploadFigure(
    upload: Omit<VoiceFigureUpload, "session">
  ): Promise<string | null> {
    const { signal } = this.#aborter;
    const sessionId = this.#id;
    const session =
      sessionId === null
        ? null
        : await this.#call({
            body: { ...upload, session: sessionId },
            endpoint: ENDPOINTS.voiceFigure,
            save: null,
            signal,
          });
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
    const { signal } = this.#aborter;
    const unsent = this.#unsentShots.get(shotId);
    const id = this.#id;
    if (!unsent || id === null) {
      return;
    }
    const session = await this.#call({
      body: { image: unsent.image, session: id, shot: unsent.shot },
      endpoint: ENDPOINTS.voiceShot,
      save: shotId,
      signal,
    });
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
    const { signal } = this.#aborter;
    if (!draft) {
      return null;
    }
    const session = await this.#call({
      body: { ...draft, kind: "create" },
      endpoint: ENDPOINTS.voiceSession,
      save: "create",
      signal,
    });
    if (session) {
      this.#id = session.id;
      this.#events.onCreated(session.id);
      for (const shotId of this.#unsentShots.keys()) {
        void this.#track(this.#upload(shotId));
      }
    }
    return session?.id ?? null;
  }

  async #call(request: SessionCall): Promise<VoiceSession | null> {
    const { save, ...call } = request;
    try {
      const session = await callDevRoute({
        ...call,
        schema: voiceSessionSchema,
      });
      if (call.signal.aborted) {
        return null;
      }
      this.apply(session);
      this.#saved(save, true);
      return session;
    } catch {
      if (!call.signal.aborted) {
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
