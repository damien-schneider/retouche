import { tmpdir } from "node:os";

import type {
  AgentSetting,
  AgentSettings,
} from "../../../../../voice/analysis-wire";
import type { SettingsReader } from "../../agent-backend";
import { type ProcessResult, runProcess } from "../../agent-process";
import { failureReason } from "../../launch/failure-reason";
import type { AgentCli, SettingsReach } from "../agent-cli";

const PROBE_TIMEOUT_MS = 30_000;

interface CatalogQuery<T> {
  args: string[];
  read: (stdout: string) => T | null;
  settings: (catalog: T, model: string | undefined) => AgentSetting[];
  stdin: string;
}

function catalogError(name: string, result: ProcessResult): string {
  if (result.ending === "aborted") {
    return `${name} took longer than ${PROBE_TIMEOUT_MS / 1000} s to list its models.`;
  }
  if (result.startError !== null) {
    return `${name} could not start: ${result.startError}`;
  }
  const reason = failureReason(result.stderr);
  return reason === ""
    ? `${name} didn't list its models.`
    : `${name} didn't list its models: ${reason}`;
}

export async function catalogSettings<T>(
  reach: SettingsReach,
  query: CatalogQuery<T>
): Promise<AgentSettings> {
  const result = await runProcess({
    args: query.args,
    command: reach.command,
    cwd: tmpdir(),
    env: reach.env,
    signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    stdin: query.stdin,
  });
  const catalog = query.read(result.stdout);
  return catalog === null
    ? { error: catalogError(reach.name, result), kind: "failed" }
    : { kind: "ready", settings: query.settings(catalog, reach.model) };
}

export function selectSetting(
  setting: Omit<AgentSetting, "value">,
  preferred: (string | null | undefined)[]
): AgentSetting[] {
  const [first] = setting.options;
  if (first === undefined) {
    return [];
  }
  const offered = preferred.find((value) =>
    setting.options.some((option) => option.value === value)
  );
  return [{ ...setting, value: offered ?? first.value }];
}

export function levelName(level: string): string {
  return level === "xhigh"
    ? "Extra high"
    : `${level.charAt(0).toUpperCase()}${level.slice(1)}`;
}

export function cliSettings(
  cli: AgentCli,
  reach: Omit<SettingsReach, "model">
): SettingsReader {
  return async (model) => {
    const wanted =
      model === undefined ? cli.defaults : { ...cli.defaults, model };
    const answer = await cli.settings({ ...reach, model: wanted.model });
    if (answer.kind !== "ready") {
      return answer;
    }
    return {
      kind: "ready",
      settings: answer.settings.flatMap((setting) =>
        selectSetting(setting, [wanted[setting.category], setting.value])
      ),
    };
  };
}
