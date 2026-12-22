import { win32 } from "node:path";

export interface CommandLine {
  args: string[];
  command: string;
  /** The arguments are escaped already: Node must pass them on untouched. */
  isVerbatim: boolean;
}

const SHIM_TARGET =
  /"(?:%~dp0|%dp0%|\$basedir)[\\/](?<target>[^"]+)"\s+(?:%\*|"\$@")/;

// As npm writes it, then as pnpm does. Node given flags of its own is left to
// the shim, which knows them.
const NODE_SHIM = /"_prog=node"[\s\S]*"%_prog%"\s+"%dp0%|^\s*node\s+"%~dp0/m;

const WINDOWS_EXTENSIONS = [".exe", ".cmd", ".bat", ".com"];

const BATCH_FILE = /\.(?:bat|cmd)$/i;

const CMD_SPECIAL = /[ !%^&()<>|"]/g;

/** The file an npm or pnpm shim starts, relative to the shim's own folder. */
export function shimTarget(shim: string): string | null {
  return SHIM_TARGET.exec(shim)?.groups?.target ?? null;
}

/** The files Windows would start for a command, leaving out the shell script npm puts beside its batch file. */
export function windowsCommandNames(command: string): string[] {
  const extension = win32.extname(command).toLowerCase();
  return WINDOWS_EXTENSIONS.includes(extension)
    ? [command]
    : WINDOWS_EXTENSIONS.map((added) => `${command}${added}`);
}

export function isBatchFile(command: string): boolean {
  return BATCH_FILE.test(command);
}

function escapeOnce(text: string): string {
  return text.replaceAll(CMD_SPECIAL, "^$&");
}

// Escaped twice: cmd.exe reads the arguments once, then the batch file reads
// them again through %*.
function escapeArgument(argument: string): string {
  const quoted = /^$|[\s"]/.test(argument)
    ? `"${argument.replaceAll(/\\*"/g, (found) => `${"\\".repeat(found.length * 2 - 1)}"`).replace(/\\+$/, "$&$&")}"`
    : argument;
  return escapeOnce(escapeOnce(quoted));
}

function throughCmd(command: string, args: string[]): CommandLine {
  if (args.some((argument) => argument.includes("\n"))) {
    throw new Error(
      `${command} is a batch file, which can't take the instructions Retouche sends. Point Retouche at the program it starts.`
    );
  }
  const line = [escapeOnce(command), ...args.map(escapeArgument)].join(" ");
  return {
    args: ["/d", "/s", "/c", `"${line}"`],
    command: "cmd.exe",
    isVerbatim: true,
  };
}

/** How Windows starts a batch file, which Node refuses to spawn: what an npm or pnpm shim points at when that can be told, cmd.exe otherwise. */
export function batchCommandLine(
  { args, command }: { args: string[]; command: string },
  batch: string
): CommandLine {
  const target = shimTarget(batch);
  if (target === null) {
    return throughCmd(command, args);
  }
  const file = win32.join(win32.dirname(command), target);
  if (win32.extname(file).toLowerCase() === ".exe") {
    return { args, command: file, isVerbatim: false };
  }
  return NODE_SHIM.test(batch)
    ? { args: [file, ...args], command: "node", isVerbatim: false }
    : throughCmd(command, args);
}
