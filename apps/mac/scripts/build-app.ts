import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

import { z } from "zod";

import { buildLook } from "./build-look.ts";
import { BUILT_APP } from "./built-app.ts";

const MAC = join(import.meta.dirname, "..");
const PACKAGE = join(MAC, "..", "..", "packages", "retouche");
const CONTENTS = join(BUILT_APP, "Contents");
const SUPPORT = join(MAC, "Support");
/** macOS keeps the permissions of an app signed by one of these from one build to the next. */
const LASTING_IDENTITY =
  /"(?<name>(?:Developer ID Application|Apple Development): [^"]+)"/u;

const manifestSchema = z.object({ version: z.string() });

function run(command: string, args: string[]): string {
  return execFileSync(command, args, {
    cwd: MAC,
    encoding: "utf-8",
    stdio: ["ignore", "pipe", "inherit"],
  });
}

function setInfo(key: string, value: string): void {
  const plist = join(CONTENTS, "Info.plist");
  run("plutil", ["-replace", key, "-string", value, plist]);
}

/**
 * What agents run, at a path that never changes. An app for this Mac starts the CLI of this clone,
 * a released one the CLI on npm.
 */
function launcher(isRelease: boolean): string {
  const cli = isRelease
    ? "npx -y retouche-dev@latest"
    : `node ${JSON.stringify(join(PACKAGE, "dist", "cli.js"))}`;
  return `#!/bin/sh
export RETOUCHE_COMMAND="$0"
exec ${cli} "$@"
`;
}

function sign(): string {
  const identities = run("security", [
    "find-identity",
    "-v",
    "-p",
    "codesigning",
  ]);
  const identity = LASTING_IDENTITY.exec(identities)?.groups?.name ?? "-";
  const entitlements = join(SUPPORT, "Retouche.entitlements");
  run("codesign", [
    "--force",
    "--options",
    "runtime",
    "--entitlements",
    entitlements,
    "--sign",
    identity,
    BUILT_APP,
  ]);
  return identity;
}

const isRelease = process.argv.includes("--release");
const { version } = manifestSchema.parse(
  JSON.parse(readFileSync(join(PACKAGE, "package.json"), "utf-8"))
);
const build = ["build", "-c", "release", "--product", "Retouche"];
run("swift", build);
const binaries = run("swift", [...build, "--show-bin-path"]).trim();

rmSync(BUILT_APP, { force: true, recursive: true });
mkdirSync(join(CONTENTS, "MacOS"), { recursive: true });
mkdirSync(join(CONTENTS, "Resources"));
cpSync(join(binaries, "Retouche"), join(CONTENTS, "MacOS", "Retouche"));
cpSync(join(SUPPORT, "Info.plist"), join(CONTENTS, "Info.plist"));
for (const name of ["AppIcon.icns", "MenuIcon.svg"]) {
  cpSync(join(SUPPORT, name), join(CONTENTS, "Resources", name));
}
buildLook(join(CONTENTS, "Resources", "look.js"));
setInfo("CFBundleShortVersionString", version);
setInfo("CFBundleVersion", version);
if (!isRelease) {
  // It can then point at itself, and tell the agent where its code is.
  setInfo("RetoucheSourceFolder", MAC);
}
writeFileSync(join(CONTENTS, "Resources", "retouche"), launcher(isRelease), {
  mode: 0o755,
});
const identity = sign();

console.log(`${BUILT_APP}, version ${version}`);
if (identity === "-") {
  console.log(
    "Signed for this build only: macOS asks for its permissions again after each one."
  );
}
