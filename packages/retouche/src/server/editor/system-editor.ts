import { spawn } from "node:child_process";
import { once } from "node:events";
import { text } from "node:stream/consumers";
import { setTimeout as sleep } from "node:timers/promises";

import { EDITOR_SCHEMES, EDITORS, type EditorId } from "../../protocol";

// Apps by the id the system knows them by: a bundle id on macOS, a desktop
// file on Linux. `installed` holds the editors whose link scheme has an app.
interface SystemApps {
  installed: ReadonlyMap<EditorId, string>;
  sourceApp: string | null;
}

// The default from before Retouche asked the system, kept for a dev server
// that sees no editor: the browser may run on another machine that has one.
const FALLBACK_EDITOR: EditorId = "vscode";
const PROBE_TIMEOUT_MS = 3000;
// The overlay waits on the status answer; a slower system names its editor in a later one.
const ANSWER_WAIT_MS = 1000;
const SCHEMES = EDITORS.map((editor) => EDITOR_SCHEMES[editor]);
const NO_APPS: SystemApps = { installed: new Map(), sourceApp: null };

// Launch Services names the app that opens `.tsx` files and the app behind
// each scheme by bundle id, one per line, empty when there is none.
const MAC_APPS = `ObjC.import("CoreServices");
function run([extension, ...schemes]) {
  const id = (ref) => {
    const value = ObjC.castRefToObject(ref);
    return value.isNil() ? "" : value.js;
  };
  const type = $.UTTypeCreatePreferredIdentifierForTag($.kUTTagClassFilenameExtension, $(extension), $());
  return [
    id($.LSCopyDefaultRoleHandlerForContentType(type, $.kLSRolesAll)),
    ...schemes.map((scheme) => id($.LSCopyDefaultHandlerForURLScheme($(scheme)))),
  ].join("\\n");
}`;

async function commandOutput(command: string, args: string[]): Promise<string> {
  const child = spawn(command, args, {
    stdio: ["ignore", "pipe", "ignore"],
    windowsHide: true,
  });
  // xdg-mime is a script: a child it leaves behind would hold the pipe open past the kill.
  const deadline = setTimeout(() => {
    child.kill();
    child.stdout.destroy();
  }, PROBE_TIMEOUT_MS);
  try {
    const [stdout] = await Promise.all([
      text(child.stdout),
      once(child, "close"),
    ]);
    return child.exitCode === 0 ? stdout : "";
  } finally {
    clearTimeout(deadline);
  }
}

// Empty when the command is missing, not permitted, fails or hangs: the system then names no app.
async function output(command: string, args: string[]): Promise<string> {
  try {
    return await commandOutput(command, args);
  } catch {
    return "";
  }
}

function installedEditors(apps: readonly string[]): Map<EditorId, string> {
  const installed = new Map<EditorId, string>();
  for (const [index, editor] of EDITORS.entries()) {
    const app = apps[index]?.trim() ?? "";
    if (app !== "") {
      installed.set(editor, app);
    }
  }
  return installed;
}

async function macApps(): Promise<SystemApps> {
  const lines = await output("osascript", [
    "-l",
    "JavaScript",
    "-e",
    MAC_APPS,
    "tsx",
    ...SCHEMES,
  ]);
  const [sourceApp = "", ...schemeApps] = lines.split("\n");
  const app = sourceApp.trim();
  return {
    installed: installedEditors(schemeApps),
    sourceApp: app === "" ? null : app,
  };
}

// Linux has no settled type for `.tsx` files, so only the schemes are asked.
async function linuxApps(): Promise<SystemApps> {
  const apps = await Promise.all(
    SCHEMES.map(
      async (scheme) =>
        await output("xdg-mime", [
          "query",
          "default",
          `x-scheme-handler/${scheme}`,
        ])
    )
  );
  return { installed: installedEditors(apps), sourceApp: null };
}

async function windowsApps(): Promise<SystemApps> {
  const apps = await Promise.all(
    SCHEMES.map(async (scheme) => {
      const key = await output("reg", [
        "query",
        `HKCR\\${scheme}`,
        "/v",
        "URL Protocol",
      ]);
      return key === "" ? "" : scheme;
    })
  );
  return { installed: installedEditors(apps), sourceApp: null };
}

const PLATFORM_APPS: Partial<
  Record<NodeJS.Platform, () => Promise<SystemApps>>
> = {
  darwin: macApps,
  linux: linuxApps,
  win32: windowsApps,
};

// The editor the system opens source files with, else the first installed.
export function pickEditor({ installed, sourceApp }: SystemApps): EditorId {
  const editors = [...installed.keys()];
  return (
    editors.find((editor) => installed.get(editor) === sourceApp) ??
    editors[0] ??
    FALLBACK_EDITOR
  );
}

async function systemEditor(): Promise<EditorId> {
  const apps = PLATFORM_APPS[process.platform];
  return pickEditor(apps === undefined ? NO_APPS : await apps());
}

// The system is asked once: installed editors rarely change while the dev server runs.
export function editorChoice(
  configured: EditorId | null
): () => Promise<EditorId> {
  let chosen = configured === null ? null : Promise.resolve(configured);
  return async () => {
    chosen ??= systemEditor();
    return await Promise.race([
      chosen,
      sleep(ANSWER_WAIT_MS, FALLBACK_EDITOR, { ref: false }),
    ]);
  };
}
