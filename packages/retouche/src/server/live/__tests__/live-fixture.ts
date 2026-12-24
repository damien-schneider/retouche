import { mkdtempSync } from "node:fs";
import { Agent, request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { LiveSession } from "../../../live/live-protocol";
import { LIVE_HEADER } from "../../../live/live-protocol";
import type { VoicePassage, VoiceSession } from "../../../protocol";
import { deferred } from "../../deferred";
import { sandboxEnv } from "../../voice/__tests__/voice-fixture";
import { followNext } from "../../voice/follow/follow-next";
import { SessionFiles } from "../../voice/session-store";
import { projectId } from "../../voice/user-folders";
import { createRepository, stampOf } from "../resolve/__tests__/git-fixture";
import {
  createStampResolver,
  type StampResolver,
} from "../resolve/stamp-resolver";
import type { Terminal } from "../terminal/terminal";

export const SITE = "https://app.example.com";

const PRICE = `export function Price() {
  return (
    <section>
      <strong>12 €</strong>
    </section>
  );
}
`;

export const PRICE_STAMP = stampOf(PRICE, 1);

export interface LiveProject {
  dataHome: string;
  /** What the next `retouche next` prints when it doesn't wait. */
  follow: () => Promise<string>;
  /** The project's voice data. */
  folder: string;
  project: string;
  resolver: StampResolver;
  root: string;
  sessions: () => Promise<VoiceSession[]>;
}

/** An app in a real Git repository, with `src/price.tsx` tracked. */
export function liveProject(): LiveProject {
  const { git, root, write } = createRepository();
  write("src/price.tsx", PRICE);
  git("add", ".");
  const env = sandboxEnv(mkdtempSync(join(tmpdir(), "retouche-live-")));
  const project = projectId(root);
  const folder = join(env.XDG_DATA_HOME, "retouche", project);
  return {
    dataHome: env.XDG_DATA_HOME,
    folder,
    follow: async () => {
      const next = await followNext({
        env,
        now: Date.now,
        project,
        reply: { kind: "cli", next: "retouche next" },
        report: null,
        waitMs: 0,
        workspace: root,
      });
      return next.ok ? next.value : next.error;
    },
    project,
    resolver: createStampResolver(root),
    root,
    sessions: async () => await new SessionFiles(() => folder).list(),
  };
}

export function said(id: string, text: string, startMs = 0): VoicePassage {
  return {
    endMs: startMs + 900,
    id,
    momentIds: ["m1"],
    page: "/pricing",
    startMs,
    text,
  };
}

/** One request, "make this price bigger", pointing at the price with a screenshot. */
export function liveSession(fields: Partial<LiveSession> = {}): LiveSession {
  return {
    endedAt: null,
    id: "live-1",
    language: "en",
    moments: [
      {
        atMs: 100,
        durationMs: 10_000,
        element: {
          ariaLabel: null,
          placeholder: null,
          role: null,
          stamps: [PRICE_STAMP],
          tag: "strong",
          textContent: "12 €",
        },
        id: "m1",
        kind: "point",
        page: "/pricing",
        rect: { height: 10, width: 10, x: 0, y: 0 },
        shotId: "s1",
      },
    ],
    origin: SITE,
    passages: [said("p1", "make this price bigger")],
    revision: 1,
    shots: [{ atMs: 100, height: 600, id: "s1", page: "/pricing", width: 800 }],
    startedAt: Date.now() - 60_000,
    ...fields,
  };
}

export interface FakeTerminal extends Terminal {
  asked: string[];
  errors: string[];
  printed: string[];
}

/** A terminal where a person gives `answers` in turn, then leaves. */
export function terminalAnswering(answers: string[]): FakeTerminal {
  const left = [...answers];
  const terminal = terminalWithNobody();
  return {
    ...terminal,
    ask: async (question) => {
      terminal.asked.push(question);
      return await Promise.resolve(left.shift() ?? null);
    },
  };
}

export function terminalWithNobody(): FakeTerminal {
  const errors: string[] = [];
  const printed: string[] = [];
  return {
    ask: null,
    asked: [],
    errors,
    print: (text) => {
      printed.push(text);
    },
    printed,
    printError: (text) => {
      errors.push(text);
    },
  };
}

type SentHeaders = Record<string, string | undefined>;

export interface Sent {
  body?: string | Uint8Array;
  headers?: SentHeaders;
  method?: string;
  path: string;
}

export interface Answered {
  headers: Record<string, string | string[] | undefined>;
  status: number;
  text: string;
}

/** A request to 127.0.0.1 with any header, those a browser would not let a page set too. */
export async function sendTo(
  port: number,
  { body, headers = {}, method = "POST", path }: Sent
): Promise<Answered> {
  const { promise, reject, resolve } = deferred<Answered>();
  const given = new Map<string, string | undefined>([
    [LIVE_HEADER, "1"],
    ["content-type", "application/json"],
    ...Object.entries(headers),
  ]);
  // As a browser's: closed after one request, a refused upload would break before its answer.
  const agent = new Agent({ keepAlive: true });
  const sent = request(
    {
      agent,
      headers: Object.fromEntries(
        [...given].filter(([, value]) => value !== undefined)
      ),
      host: "127.0.0.1",
      method,
      path,
      port,
    },
    (response) => {
      let text = "";
      response.setEncoding("utf-8");
      response.on("data", (chunk: string) => {
        text += chunk;
      });
      response.once("end", () => {
        agent.destroy();
        resolve({
          headers: response.headers,
          status: response.statusCode ?? 0,
          text,
        });
      });
    }
  );
  sent.once("error", reject);
  sent.end(body);
  return await promise;
}

export async function statusOf(answer: Promise<Answered>): Promise<number> {
  const { status } = await answer;
  return status;
}
