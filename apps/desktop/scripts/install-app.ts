import { execFileSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";

import {
  readRecording,
  recordingIds,
  recordingsFolder,
} from "../../../packages/retouche/src/server/screen/recording/recording-files.ts";
import { APP_FILE, BUILT_APP } from "./built-app.ts";

const ROOT = join(import.meta.dirname, "../../..");
const INSTALLED_APP = join("/Applications", APP_FILE);

/** Prints whether the app was open, once it has quit. */
const QUIT = `
set wasOpen to application id "dev.retouche.desktop" is running
if wasOpen then
  tell application id "dev.retouche.desktop" to quit
  repeat while application id "dev.retouche.desktop" is running
    delay 0.2
  end repeat
end if
return wasOpen
`;

async function isRecording(): Promise<boolean> {
  const folder = recordingsFolder(process.env);
  const ids = await recordingIds(folder);
  const last = ids.at(-1);
  if (last === undefined) {
    return false;
  }
  const read = await readRecording(folder, last);
  if (!read.ok) {
    throw new Error(read.error);
  }
  return read.value?.isLive === true;
}

/** Quitting ends a recording, and a build replaces the CLI the agent following it runs. */
async function refuseWhileRecording(): Promise<void> {
  if (await isRecording()) {
    throw new Error(
      "Retouche is recording. Click Stop, then run this again: the installed app was left as it is."
    );
  }
}

/** Tells whether it was open. */
function quitApp(): boolean {
  // macOS knows no app by this id until it is installed once.
  if (!existsSync(INSTALLED_APP)) {
    return false;
  }
  const printed = execFileSync("osascript", ["-e", QUIT], {
    encoding: "utf-8",
    timeout: 30_000,
  });
  return printed.trim() === "true";
}

function openApp(): void {
  // `open` hands its environment to the app, and an agent's shell can end every process that carries its own.
  execFileSync("/usr/bin/open", ["-g", INSTALLED_APP], { env: {} });
}

await refuseWhileRecording();
execFileSync("bun", ["run", "build:desktop"], { cwd: ROOT, stdio: "inherit" });
await refuseWhileRecording();
const wasOpen = quitApp();
rmSync(INSTALLED_APP, { force: true, recursive: true });
execFileSync("ditto", [BUILT_APP, INSTALLED_APP]);
if (wasOpen) {
  openApp();
}
console.log(`Installed ${INSTALLED_APP}${wasOpen ? " and reopened it" : ""}`);
