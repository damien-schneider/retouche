import { type ChildProcess, spawn } from "node:child_process";
import { createServer } from "node:net";
import { createInterface } from "node:readline";

import { z } from "zod";

import { deferred } from "../../../../deferred";

const READY_TIMEOUT_MS = 120_000;
const KEPT_LINES = 6;

const addressSchema = z.object({ port: z.number().int().positive() });

export interface ProcessCommand {
  args: readonly string[];
  command: string;
  cwd: string;
  env: Record<string, string>;
  isReady: (line: string) => boolean;
  name: string;
}

// Runs a native server under a Node watcher that stops it once the dev server's
// pipe closes, so a dev server killed outright leaves no model in memory.
const WATCHER = `
const { spawn } = require("node:child_process");
const [command, ...args] = JSON.parse(process.env.RETOUCHE_ENGINE);
const child = spawn(command, args, { stdio: ["ignore", "inherit", "inherit"] });
const stop = () => child.kill();
process.stdin.on("end", stop).resume();
process.on("SIGTERM", stop);
child.on("error", (error) => { console.error(error.message); process.exit(1); });
child.on("exit", (code) => process.exit(code ?? 1));
`;

export function watched(
  command: string,
  args: readonly string[]
): Pick<ProcessCommand, "args" | "command"> & { env: Record<string, string> } {
  return {
    args: ["-e", WATCHER],
    command: process.execPath,
    env: { RETOUCHE_ENGINE: JSON.stringify([command, ...args]) },
  };
}

function lastWords(lines: readonly string[]): string {
  const said = lines.join(" ").trim();
  return said === "" ? "" : `: ${said}`;
}

export async function freePort(): Promise<number> {
  const server = createServer();
  const { promise, reject, resolve } = deferred<number>();
  server.once("error", reject);
  server.listen(0, "127.0.0.1", () => {
    const { port } = addressSchema.parse(server.address());
    server.close(() => {
      resolve(port);
    });
  });
  return await promise;
}

export class EngineProcess {
  readonly #child: ChildProcess;
  readonly #listeners = new Set<(line: string) => void>();
  readonly #lines: string[] = [];
  readonly #exited = deferred<string>();
  readonly #name: string;
  readonly #stopOnExit = () => {
    this.stop();
  };

  constructor(command: ProcessCommand) {
    this.#name = command.name;
    this.#child = spawn(command.command, command.args, {
      cwd: command.cwd,
      env: command.env,
      stdio: ["pipe", "pipe", "pipe"],
    });
    for (const output of [this.#child.stdout, this.#child.stderr]) {
      if (output !== null) {
        createInterface({ input: output }).on("line", (line) => {
          this.#heard(line);
        });
      }
    }
    this.#child.once("error", (error) => {
      this.#exited.resolve(`${this.#name} couldn’t start: ${error.message}`);
    });
    // A write racing the child's death fails with EPIPE; the exit handler below
    // already reports why the engine stopped, so the write error adds nothing.
    this.#child.stdin?.on("error", () => {});
    this.#child.once("exit", () => {
      process.off("exit", this.#stopOnExit);
      this.#exited.resolve(`${this.#name} stopped${lastWords(this.#lines)}`);
    });
    process.once("exit", this.#stopOnExit);
  }

  get exited(): Promise<string> {
    return this.#exited.promise;
  }

  async ready(isReady: (line: string) => boolean): Promise<void> {
    const { promise, reject, resolve } = deferred<null>();
    const listener = (line: string) => {
      if (isReady(line)) {
        resolve(null);
      }
    };
    this.#listeners.add(listener);
    const timer = setTimeout(() => {
      reject(new Error(`${this.#name} took too long to start.`));
    }, READY_TIMEOUT_MS);
    void (async () => {
      reject(new Error(await this.exited));
    })();
    try {
      await promise;
    } finally {
      clearTimeout(timer);
      this.#listeners.delete(listener);
    }
  }

  onLine(listener: (line: string) => void): void {
    this.#listeners.add(listener);
  }

  send(line: string): void {
    this.#child.stdin?.write(`${line}\n`);
  }

  stop(): void {
    this.#child.kill();
  }

  #heard(line: string): void {
    this.#lines.push(line);
    this.#lines.splice(0, this.#lines.length - KEPT_LINES);
    for (const listener of this.#listeners) {
      listener(line);
    }
  }
}

export async function startProcess(
  command: ProcessCommand
): Promise<EngineProcess> {
  const engine = new EngineProcess(command);
  try {
    await engine.ready(command.isReady);
  } catch (error) {
    engine.stop();
    throw error;
  }
  return engine;
}
