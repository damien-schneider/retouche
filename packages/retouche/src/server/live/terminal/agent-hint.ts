import { followCommand } from "../../../voice/follow-prompt";
import { cliCommand } from "../../voice/follow/follow-route";

/** How to start an agent on `project`, for a person to paste. `script` is this CLI. */
export function agentHint(script: string, project: string): string {
  const command = cliCommand(script);
  return [
    "To have a coding agent make the changes, paste this to it:",
    "",
    `  Run \`${followCommand({ command, project })}\` and do what it prints, until it tells you to stop.`,
    "",
    `Over MCP instead, its server is: ${command} mcp --project ${project}`,
  ].join("\n");
}
