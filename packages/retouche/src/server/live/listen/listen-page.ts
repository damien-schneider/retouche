import { once } from "node:events";
import type { Server } from "node:http";

import { z } from "zod";

import { LISTEN_PORT } from "../../../live/live-protocol";
import { isFollowing, readFollower } from "../../voice/follow/follow-files";
import { LiveImports } from "../import/live-import";
import { SHOT_WAIT_MS } from "../import/passage-shots";
import type { StampResolver } from "../resolve/stamp-resolver";
import { requestLine, SHORT_REQUEST_CHARS } from "../terminal/request-line";
import type { Terminal } from "../terminal/terminal";
import { terminalLine } from "../terminal/terminal-text";
import { startListener } from "./live-listener";
import { PairingCodes } from "./pairing-codes";
import { ReceivedSessions } from "./received-sessions";

export interface ListenOptions {
  /** How to start an agent on the project. */
  agentHint: string;
  /** The project's voice data. */
  folder: string;
  origin: string;
  resolver: StampResolver;
  stop: AbortController;
  terminal: Terminal;
}

interface ListenSettings {
  port: number;
  shotWaitMs: number;
}

const SETTINGS: ListenSettings = {
  port: LISTEN_PORT,
  shotWaitMs: SHOT_WAIT_MS,
};

const TOO_MANY_CODES =
  "Five wrong codes in a row, so the listener stopped. If that was not you, another page is guessing. Run the command again for a new code.";

const CLOSE_MS = 300;

const portTakenSchema = z.object({ code: z.literal("EADDRINUSE") });

async function untilStopped(
  server: Server,
  { signal }: AbortController
): Promise<void> {
  if (!signal.aborted) {
    await once(signal, "abort");
  }
  const closed = once(server, "close");
  server.close();
  // Time for an answer on its way; a page keeps its connection open long after.
  const cutOff = setTimeout(() => {
    server.closeAllConnections();
  }, CLOSE_MS);
  await closed;
  clearTimeout(cutOff);
}

async function serve(
  { agentHint, folder, origin, resolver, stop, terminal }: ListenOptions,
  { port, shotWaitMs }: ListenSettings
): Promise<number> {
  const codes = new PairingCodes();
  const onError = (reason: string): void => {
    terminal.printError(
      `Something sent could not be saved: ${terminalLine(reason)}`
    );
  };
  const received = new ReceivedSessions({
    imports: new LiveImports(folder, resolver),
    onError,
    onRequest: (passage, { moments }) => {
      terminal.print(requestLine(passage, moments, SHORT_REQUEST_CHARS));
    },
    origin,
    shotWaitMs,
  });
  const server = await startListener({
    codes,
    hasAgent: async () => isFollowing(await readFollower(folder), Date.now()),
    onError,
    onPaired: () => {
      terminal.print(`Connected. Code for another tab: ${codes.shown}`);
    },
    onTooManyCodes: () => {
      terminal.printError(TOO_MANY_CODES);
      stop.abort();
    },
    origin,
    port,
    received,
  });
  terminal.print(
    `Listening to ${origin} on this computer.\nCode to type in the page: ${codes.shown}\n\n${agentHint}\n`
  );
  await untilStopped(server, stop);
  await received.close();
  return codes.isExhausted ? 1 : 0;
}

/**
 * Receives what pages of `origin` record in this computer's browser, until
 * `stop` aborts. Resolves to the exit code.
 */
export async function listenToPage(
  options: ListenOptions,
  settings: ListenSettings = SETTINGS
): Promise<number> {
  try {
    return await serve(options, settings);
  } catch (error) {
    if (portTakenSchema.safeParse(error).success) {
      options.terminal.printError(
        `Port ${settings.port} is taken, most likely by another \`retouche listen\`. Stop it, then run the command again.`
      );
      return 1;
    }
    throw error;
  }
}
