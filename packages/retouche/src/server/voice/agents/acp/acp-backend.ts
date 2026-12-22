import { type ClientConnection, methods } from "@agentclientprotocol/sdk";
import { z } from "zod";

import { deferred } from "../../../deferred";
import {
  AGENT_TIMEOUT_MS,
  type AgentBackend,
  type BackendCall,
  type BackendReply,
  CANCELLED,
  notSignedIn,
  tookTooLong,
} from "../agent-backend";
import { oneLine } from "../launch/failure-reason";
import { jsonAnswer } from "../text-answer";
import { lenient } from "../usage";
import { cardSetup } from "./acp-permission";
import {
  type AcpLaunch,
  type AgentExit,
  exitMessage,
  startAgentProcess,
} from "./acp-process";
import { unknownMode } from "./acp-session-config";
import { type StopReason, takeTurn, type TurnOutcome } from "./acp-turn";

const AUTH_REQUIRED = -32_000;

const INTERNAL_ERROR = -32_603;

const caughtSchema = z.object({
  code: z.number().optional(),
  data: lenient(z.object({ details: z.string().min(1) })),
  message: z.string(),
});

type Caught = z.infer<typeof caughtSchema>;

const CANCEL_GRACE_MS = 2000;

const STOP_PHRASES: Record<Exclude<StopReason, "end_turn">, string> = {
  cancelled: "cancelled its answer",
  max_tokens: "ran out of tokens before finishing its answer",
  max_turn_requests: "reached its turn limit before answering",
  refusal: "refused to write this feedback",
};

type Stop = "aborted" | "timeout";

interface Deadline {
  dispose: () => void;
  reached: Promise<Stop>;
}

interface Running {
  config: AcpLaunch;
  connection: ClientConnection;
  exited: Promise<BackendReply>;
  sessionId: string | null;
  turn: Promise<TurnOutcome>;
}

function failure(error: string): BackendReply {
  return { error, ok: false, usage: null };
}

function deadline(signal: AbortSignal): Deadline {
  const { promise, resolve } = deferred<Stop>();
  const onAbort = (): void => {
    resolve("aborted");
  };
  const timer = setTimeout(() => {
    resolve("timeout");
  }, AGENT_TIMEOUT_MS);
  signal.addEventListener("abort", onAbort, { once: true });
  if (signal.aborted) {
    onAbort();
  }
  return {
    dispose: () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
    },
    reached: promise,
  };
}

interface AcpFailure {
  message: string;
  signedOut: boolean;
}

// An agent on the ACP SDK answers its own errors as "Internal error", with what
// went wrong beside it.
function reasonOf({ code, data, message }: Caught): string {
  return code === INTERNAL_ERROR ? (data?.details ?? message) : message;
}

export function acpFailure(config: AcpLaunch, cause: unknown): AcpFailure {
  const caught = caughtSchema.safeParse(cause);
  if (caught.success && caught.data.code === AUTH_REQUIRED) {
    return {
      message: notSignedIn(config.name, config.signInCommand ?? config.command),
      signedOut: true,
    };
  }
  const reason = caught.success ? reasonOf(caught.data) : String(cause);
  return {
    message: `${config.name} failed: ${oneLine(reason)}`,
    signedOut: false,
  };
}

async function exitReply(
  config: AcpLaunch,
  exiting: Promise<AgentExit>
): Promise<BackendReply> {
  return failure(exitMessage(config.name, await exiting));
}

function turnReply(config: AcpLaunch, turn: TurnOutcome): BackendReply {
  if (turn.kind === "unknown-mode") {
    return failure(unknownMode(config.name, config.mode, turn.available));
  }
  return turn.stopReason === "end_turn"
    ? jsonAnswer(turn.text, turn.usage)
    : {
        error: `${config.name} ${STOP_PHRASES[turn.stopReason]}.`,
        ok: false,
        usage: turn.usage,
      };
}

async function answered(running: Running): Promise<BackendReply> {
  const { config } = running;
  try {
    return turnReply(config, await running.turn);
  } catch (error) {
    if (running.connection.signal.aborted) {
      return await running.exited;
    }
    return failure(acpFailure(config, error).message);
  }
}

async function cancelTurn(running: Running): Promise<void> {
  const { connection, sessionId } = running;
  if (sessionId === null || connection.signal.aborted) {
    return;
  }
  await connection.agent
    .notify(methods.agent.session.cancel, { sessionId })
    .catch(() => null);
  const { promise, resolve } = deferred<null>();
  const timer = setTimeout(resolve, CANCEL_GRACE_MS, null);
  await Promise.race([running.turn.catch(() => null), promise]);
  clearTimeout(timer);
}

function stopReply(config: AcpLaunch, stop: Stop): BackendReply {
  return stop === "aborted"
    ? failure(CANCELLED)
    : failure(tookTooLong(config.name));
}

async function runAcp(
  config: AcpLaunch,
  call: BackendCall
): Promise<BackendReply> {
  const agentProcess = startAgentProcess(config, call);
  const setup = cardSetup(call.workdir);
  const connection = setup.connect(agentProcess.stream);
  const limit = deadline(call.signal);
  const running: Running = {
    config,
    connection,
    exited: exitReply(config, agentProcess.exit),
    sessionId: null,
    turn: takeTurn({
      agent: connection.agent,
      mode: config.mode,
      onSession: (sessionId) => {
        running.sessionId = sessionId;
      },
      onStep: call.onStep,
      prompt: call.prompt,
      settings: { ...config.defaults, ...call.settings },
      setup,
    }),
  };
  try {
    const reply = await Promise.race([
      answered(running),
      running.exited,
      limit.reached.then(() => null),
    ]);
    if (reply !== null) {
      return reply;
    }
    await cancelTurn(running);
    return stopReply(config, await limit.reached);
  } finally {
    limit.dispose();
    connection.close();
    await agentProcess.stop();
  }
}

export function createAcpBackend(config: AcpLaunch): AgentBackend {
  return { run: async (call) => await runAcp(config, call) };
}
