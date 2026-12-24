import { once } from "node:events";
import { createServer, type Server } from "node:http";

import { expect, onTestFinished, vi } from "vitest";

import { livePairAnswerSchema } from "../../../live/live-protocol";
import { listenToPage } from "../listen/listen-page";
import {
  type Answered,
  type FakeTerminal,
  type LiveProject,
  liveProject,
  type Sent,
  sendTo,
  SITE,
  terminalWithNobody,
} from "./live-fixture";
import { listeningSchema } from "./route-fixture";

const CODE = /[A-Z2-9]{4}-[A-Z2-9]{4}/g;

export async function serverOnFreePort(): Promise<{
  port: number;
  server: Server;
}> {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return { port: listeningSchema.parse(server.address()).port, server };
}

async function freePort(): Promise<number> {
  const { port, server } = await serverOnFreePort();
  server.close();
  await once(server, "close");
  return port;
}

export interface Listening {
  exit: Promise<number>;
  post: (sent: Sent) => Promise<Answered>;
  project: LiveProject;
  stop: () => Promise<number>;
  terminal: FakeTerminal;
}

export async function listening(
  project = liveProject(),
  shotWaitMs = 60_000
): Promise<Listening> {
  const port = await freePort();
  const terminal = terminalWithNobody();
  const stop = new AbortController();
  const exit = listenToPage(
    { ...project, agentHint: "", origin: SITE, stop, terminal },
    { port, shotWaitMs }
  );
  const stopped = async (): Promise<number> => {
    stop.abort();
    return await exit;
  };
  onTestFinished(async () => {
    await stopped();
  });
  await vi.waitFor(() => {
    expect(terminal.printed).not.toHaveLength(0);
  });
  return {
    exit,
    post: async (sent) =>
      await sendTo(port, {
        ...sent,
        headers: { origin: SITE, ...sent.headers },
      }),
    project,
    stop: stopped,
    terminal,
  };
}

export function shownCode({ terminal }: Listening): string {
  return terminal.printed.join("\n").match(CODE)?.at(-1) ?? "";
}

export async function pair(
  listener: Listening,
  code: string
): Promise<Answered> {
  return await listener.post({
    body: JSON.stringify({ code }),
    path: "/pair",
  });
}

export type Page = (sent: Sent) => Promise<Answered>;

export async function pairedPage(listener: Listening): Promise<Page> {
  const answer = await pair(listener, shownCode(listener));
  const { token } = livePairAnswerSchema.parse(JSON.parse(answer.text));
  return async (sent) =>
    await listener.post({
      ...sent,
      headers: { authorization: `Bearer ${token}`, ...sent.headers },
    });
}
