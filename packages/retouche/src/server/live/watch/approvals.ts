import type { LiveSession } from "../../../live/live-protocol";
import type { VoicePassage } from "../../../protocol";
import type { LiveImports, LiveShots } from "../import/live-import";
import { shotsOf } from "../import/passage-shots";
import { recordingLine } from "../terminal/recording-line";
import { requestLine } from "../terminal/request-line";
import type { Terminal } from "../terminal/terminal";
import type { RouteClient } from "./route-client";

const CHOICES =
  "[y] hand over  [n] skip  [a] all from this session  [q] quit > ";

type Choice = "all" | "no" | "quit" | "yes";

const CHOICE_OF = new Map<string, Choice>([
  ["a", "all"],
  ["n", "no"],
  ["q", "quit"],
  ["y", "yes"],
]);

export type Asking = NonNullable<Terminal["ask"]>;

export interface ApprovalOptions {
  ask: Asking;
  client: RouteClient;
  imports: LiveImports;
  origin: string;
  shotWaitMs: number;
  terminal: Terminal;
}

/** `waiting` when a request still waits for an image: the session must be read again. */
export type Reviewed = "done" | "quit" | "waiting";

interface Asked {
  key: string;
  passage: VoicePassage;
  session: LiveSession;
}

/**
 * Asks about each request read from the app's route, and saves only the ones
 * approved. Being saved is the approval, so what is saved never changes: a page
 * can't get an approval and then say something else.
 */
export class Approvals {
  readonly #allFrom = new Set<string>();
  readonly #options: ApprovalOptions;
  readonly #skipped = new Set<string>();
  readonly #waitingSince = new Map<string, number>();

  constructor(options: ApprovalOptions) {
    this.#options = options;
  }

  async review(key: string, session: LiveSession): Promise<Reviewed> {
    const saved = await this.#options.imports.find(this.#savedKey(key));
    const approved = new Set(saved?.passages.map(({ id }) => id));
    const undecided = session.passages.filter(
      ({ id }) => !approved.has(id) && !this.#skipped.has(`${key} ${id}`)
    );
    let isWaiting = false;
    for (const passage of undecided) {
      const asked = { key, passage, session };
      const shots = await this.#shotsFor(asked);
      if (shots === null) {
        isWaiting = true;
        continue;
      }
      const choice = await this.#choose(asked);
      if (choice === "quit") {
        return "quit";
      }
      await this.#settle(asked, shots, choice);
    }
    if (isWaiting) {
      return "waiting";
    }
    if (session.endedAt !== null) {
      await this.#end(key, session);
    }
    return "done";
  }

  #savedKey(key: string): string {
    return `route ${this.#options.origin} ${key}`;
  }

  /** The images `passage` points at, or null while one may still be on its way. */
  async #shotsFor({ key, passage, session }: Asked): Promise<LiveShots | null> {
    const wanted = shotsOf(session, passage);
    const shots = new Map<string, Uint8Array>();
    for (const shot of wanted) {
      const bytes = await this.#options.client.shot(key, shot);
      if (bytes !== null) {
        shots.set(shot, bytes);
      }
    }
    const waiting = `${key} ${passage.id}`;
    const since = this.#waitingSince.get(waiting) ?? Date.now();
    this.#waitingSince.set(waiting, since);
    const hasWaited = Date.now() - since >= this.#options.shotWaitMs;
    return shots.size === wanted.length || hasWaited ? shots : null;
  }

  async #choose({ key, passage, session }: Asked): Promise<Choice> {
    const { ask, imports, terminal } = this.#options;
    const moments = await imports.located(
      this.#savedKey(key),
      session.moments.filter(({ id }) => passage.momentIds.includes(id))
    );
    terminal.print(`\n${requestLine(passage, moments)}`);
    if (this.#allFrom.has(key)) {
      return "yes";
    }
    for (;;) {
      const answer = await ask(CHOICES);
      const choice =
        answer === null ? "quit" : CHOICE_OF.get(answer.trim().toLowerCase());
      if (choice !== undefined) {
        return choice;
      }
    }
  }

  async #settle(
    { key, passage, session }: Asked,
    shots: LiveShots,
    choice: Exclude<Choice, "quit">
  ): Promise<void> {
    if (choice === "no") {
      this.#skipped.add(`${key} ${passage.id}`);
      return;
    }
    if (choice === "all") {
      this.#allFrom.add(key);
    }
    const { imports, origin, terminal } = this.#options;
    const pointed = new Set(passage.momentIds);
    const moments = session.moments
      .filter(({ id }) => pointed.has(id))
      .map((moment) => ({
        ...moment,
        shotId:
          moment.shotId !== null && shots.has(moment.shotId)
            ? moment.shotId
            : null,
      }));
    const here = new Set(moments.map(({ id }) => id));
    const saved = await imports.save({
      isPart: true,
      key: this.#savedKey(key),
      live: "follow",
      session: {
        ...session,
        endedAt: null,
        moments,
        origin,
        passages: [
          {
            ...passage,
            momentIds: passage.momentIds.filter((id) => here.has(id)),
          },
        ],
        shots: session.shots.filter(({ id }) => shots.has(id)),
      },
      shots,
    });
    if (saved.passages.length === 1) {
      terminal.print(`Handed over. ${recordingLine(saved)}`);
    }
  }

  /** Tells the agent nothing more comes, once every request is decided. */
  async #end(key: string, session: LiveSession): Promise<void> {
    const { imports, origin } = this.#options;
    if ((await imports.find(this.#savedKey(key))) === null) {
      return;
    }
    await imports.save({
      isPart: true,
      key: this.#savedKey(key),
      live: "follow",
      session: { ...session, moments: [], origin, passages: [], shots: [] },
      shots: new Map(),
    });
  }
}
