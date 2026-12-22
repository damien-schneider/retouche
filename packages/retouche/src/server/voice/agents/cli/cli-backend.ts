import type { AgentChoices, VoiceAgent } from "../../../../protocol";
import { pickedChoices } from "../../../../voice/analysis-wire";
import { deferred } from "../../../deferred";
import {
  type AgentBackend,
  CANCELLED,
  notSignedIn,
  type SettingsReader,
  tookTooLong,
  unreadableAnswer,
} from "../agent-backend";
import { type ProcessResult, runProcess } from "../agent-process";
import { failureReason, oneLine } from "../launch/failure-reason";
import type { AgentCli, AgentReply } from "./agent-cli";

interface CliAgent {
  agent: VoiceAgent;
  cli: AgentCli;
  command: string;
  settings: SettingsReader;
}

const SIGN_IN =
  /not logged in|\blog ?in\b|\bsign ?in\b|unauthori[sz]ed|\b401\b|api key/i;

function processError(
  agent: VoiceAgent,
  result: ProcessResult,
  reply: AgentReply
): string {
  const { id, name } = agent;
  if (result.ending === "aborted") {
    return CANCELLED;
  }
  if (result.ending === "timeout") {
    return tookTooLong(name);
  }
  if (result.ending === "flooded") {
    return `${name} was stopped: it printed far more than an answer.`;
  }
  if (result.startError !== null) {
    return `${name} could not start: ${result.startError}`;
  }
  const failed = reply.ok ? "" : oneLine(reply.error ?? "");
  const reason = failed === "" ? failureReason(result.stderr) : failed;
  if (SIGN_IN.test(reason)) {
    return notSignedIn(name, id);
  }
  if (failed !== "") {
    return `${name} failed: ${reason}`;
  }
  if (result.code !== 0) {
    const detail = reason === "" ? "." : `: ${reason}`;
    return `${name} exited with code ${result.code ?? "?"}${detail}`;
  }
  return unreadableAnswer(name);
}

async function runChoices(
  { cli, settings }: CliAgent,
  { chosen, signal }: { chosen: AgentChoices; signal: AbortSignal }
): Promise<AgentChoices | null> {
  const stopped = deferred<null>();
  const onAbort = (): void => {
    stopped.resolve(null);
  };
  signal.addEventListener("abort", onAbort, { once: true });
  if (signal.aborted) {
    onAbort();
  }
  try {
    const answer = await Promise.race([
      settings(chosen.model),
      stopped.promise,
    ]);
    if (answer === null) {
      return null;
    }
    return answer.kind === "ready"
      ? pickedChoices(answer.settings, chosen)
      : { ...cli.defaults, ...chosen };
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}

export function createCliBackend(cliAgent: CliAgent): AgentBackend {
  const { agent, cli, command } = cliAgent;
  return {
    run: async ({ env, onStep, prompt, settings, signal, workdir }) => {
      const choices = await runChoices(cliAgent, { chosen: settings, signal });
      if (choices === null) {
        return { error: CANCELLED, ok: false, usage: null };
      }
      const invocation = await cli.prepare(prompt, workdir, choices);
      const readSteps = cli.stepReader();
      const result = await runProcess({
        ...invocation,
        command,
        cwd: workdir,
        env: { ...env, ...invocation.env },
        onLine: (line) => {
          for (const step of readSteps(line)) {
            onStep(step);
          }
        },
        signal,
      });
      const reply = cli.read(result.stdout);
      if (reply.ok && result.ending === "exited") {
        return reply;
      }
      return {
        error: processError(agent, result, reply),
        ok: false,
        usage: reply.usage,
      };
    },
  };
}
