import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { z } from "zod";

import { BUILT_APP } from "./built-app.ts";

const DESKTOP = join(import.meta.dirname, "..");
const PACKAGE = join(DESKTOP, "../../packages/retouche/package.json");
/** macOS keeps the permissions of an app signed by one of these from one build to the next. */
const LASTING_IDENTITY =
  /"(?<name>(?:Developer ID Application|Apple Development): [^"]+)"/u;
const FOR_THIS_BUILD_ONLY = "-";

const manifestSchema = z.object({ version: z.string() });

function packageVersion(): string {
  const manifest = readFileSync(PACKAGE, "utf-8");
  return manifestSchema.parse(JSON.parse(manifest)).version;
}

function signingIdentity(): string {
  const identities = execFileSync(
    "security",
    ["find-identity", "-v", "-p", "codesigning"],
    { encoding: "utf-8" }
  );
  const lasting = LASTING_IDENTITY.exec(identities)?.groups?.name;
  return lasting ?? FOR_THIS_BUILD_ONLY;
}

/** The app of this clone runs the CLI of this clone, a released one the CLI on npm. */
function releaseEnvironment(): Record<string, string> {
  return process.argv.includes("--release") ? { RETOUCHE_RELEASE: "1" } : {};
}

function buildApp(version: string, identity: string): void {
  const config = JSON.stringify({ version });
  execFileSync("bun", ["run", "tauri", "build", "--config", config], {
    cwd: DESKTOP,
    env: {
      ...process.env,
      ...releaseEnvironment(),
      APPLE_SIGNING_IDENTITY: identity,
    },
    stdio: "inherit",
  });
}

const version = packageVersion();
const identity = signingIdentity();
buildApp(version, identity);

console.log(`${BUILT_APP}, version ${version}`);
if (identity === FOR_THIS_BUILD_ONLY) {
  console.log(
    "Signed for this build only: macOS asks for its permissions again after each one."
  );
}
