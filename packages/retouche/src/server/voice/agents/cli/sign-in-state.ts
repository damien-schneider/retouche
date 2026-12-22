import type { AgentState } from "../../../../protocol";
import type { RouteEnv } from "../../../options";
import { runProcess } from "../agent-process";
import type { SignInCheck } from "./agent-cli";

const CHECK_TIMEOUT_MS = 5000;

const READY_MS = 30_000;

/** Answers with the last known state once `spent` settles before the check. */
export type SignInReader = (spent: Promise<null>) => Promise<AgentState>;

export type SignInKeeper = (
  command: string,
  check: SignInCheck,
  env: RouteEnv
) => SignInReader;

interface KeptState {
  asking: Promise<AgentState> | null;
  at: number;
  state: AgentState;
}

async function signInState(
  command: string,
  check: SignInCheck,
  env: RouteEnv
): Promise<AgentState> {
  if (check.keyEnv !== null && (env[check.keyEnv] ?? "") !== "") {
    return "unchecked";
  }
  const result = await runProcess({
    args: check.args,
    command,
    cwd: process.cwd(),
    env,
    signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    stdin: "",
  });
  if (result.ending !== "exited" || result.startError !== null) {
    return "unchecked";
  }
  return result.code === 0 ? "ready" : "signed-out";
}

/** Runs one check of an agent at a time, however many pages ask. Only "ready"
 *  is kept for a while: someone signed out comes back once they signed in. */
export function keepSignIns(): SignInKeeper {
  const states = new Map<string, KeptState>();
  return (command, check, env) => {
    const kept: KeptState = states.get(command) ?? {
      asking: null,
      at: 0,
      state: "unchecked",
    };
    states.set(command, kept);
    const ask = async (): Promise<AgentState> => {
      try {
        kept.state = await signInState(command, check, env);
        kept.at = Date.now();
        return kept.state;
      } finally {
        kept.asking = null;
      }
    };
    return async (spent) => {
      if (kept.state === "ready" && Date.now() - kept.at <= READY_MS) {
        return "ready";
      }
      kept.asking ??= ask();
      return (await Promise.race([kept.asking, spent])) ?? kept.state;
    };
  };
}
