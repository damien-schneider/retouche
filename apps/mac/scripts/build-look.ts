import { execFileSync } from "node:child_process";
import { join } from "node:path";

const AGENT_VIEW = join(
  import.meta.dirname,
  "../../../packages/retouche/src/server/screen/seen/agent-view.ts"
);

/** The code of `retouche look` that says what an agent sees, as one script the app runs without Node. */
export function buildLook(script: string): void {
  execFileSync(
    "bun",
    [
      "build",
      AGENT_VIEW,
      "--format=iife",
      "--target=browser",
      `--outfile=${script}`,
    ],
    { stdio: ["ignore", "ignore", "inherit"] }
  );
}

if (import.meta.main) {
  // Where the Swift tests take it.
  buildLook(join(import.meta.dirname, "../dist/look.js"));
}
