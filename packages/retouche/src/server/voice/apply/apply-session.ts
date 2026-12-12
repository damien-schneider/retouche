import { client, type McpServerStdio, methods } from "@agentclientprotocol/sdk";

import type { RouteEnv } from "../../options";
import type { SessionSetup } from "../agents/acp/acp-session-config";
import type { Approvals } from "./apply-approvals";

/** The data folder follows these; the agent may start MCP servers without them. */
const DATA_ENVS = ["HOME", "LOCALAPPDATA", "XDG_DATA_HOME"];

interface EditSetting {
  approvals: Approvals;
  report: McpServerStdio;
  workspace: string;
}

/**
 * The edit session: the repo as its folder, the page answering every
 * permission request and form, and the report tool as its one MCP server.
 */
export function editSetup(setting: EditSetting): SessionSetup<"edits"> {
  const { approvals } = setting;
  return {
    connect: (stream) =>
      client({ name: "retouche" })
        .onRequest(
          methods.client.session.requestPermission,
          async ({ params }) => ({ outcome: await approvals.ask(params) })
        )
        .onRequest(
          methods.client.elicitation.create,
          async ({ params }) => await approvals.fill(params)
        )
        .connect(stream),
    cwd: setting.workspace,
    forms: { form: {} },
    job: "edits",
    mcpServers: [setting.report],
  };
}

function dataEnv(env: RouteEnv): McpServerStdio["env"] {
  return DATA_ENVS.flatMap((name) => {
    const value = env[name];
    return value === undefined || value === "" ? [] : [{ name, value }];
  });
}

/** The `report_feedback` server as the agent starts it: this same CLI, bound to the project. */
export function reportServer(setting: {
  cli: string;
  env: RouteEnv;
  project: string;
}): McpServerStdio {
  return {
    args: [setting.cli, "report", "--project", setting.project],
    command: process.execPath,
    env: dataEnv(setting.env),
    name: "retouche",
  };
}
