// @vitest-environment node
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, it } from "vitest";

import { stampOf } from "../live/resolve/__tests__/git-fixture";

const ADAPTER = join(import.meta.dirname, "../adapters/bun.ts");

const PAGE = `import { Link } from "ui";
import { title } from "./title.js";
export const Page = (props: { id: string }) => <main id={props.id}>{title}<Link /></main>;
`;

it("marks the app's elements in a build made by Bun, and leaves installed packages alone", () => {
  const folder = mkdtempSync(join(tmpdir(), "retouche-bun-build-"));
  const ui = join(folder, "node_modules/ui");
  mkdirSync(ui, { recursive: true });
  writeFileSync(join(folder, "page.tsx"), PAGE);
  writeFileSync(join(folder, "title.js"), 'export const title = "Pricing";\n');
  writeFileSync(join(ui, "package.json"), '{"main":"index.jsx","name":"ui"}');
  writeFileSync(join(ui, "index.jsx"), "export const Link = () => <a />;\n");
  writeFileSync(
    join(folder, "build.ts"),
    `import { retoucheStamps } from ${JSON.stringify(ADAPTER)};
await Bun.build({
  entrypoints: ["page.tsx"],
  external: ["react"],
  outdir: "dist",
  plugins: [retoucheStamps()],
});
`
  );

  const run = spawnSync("bun", ["build.ts"], {
    cwd: folder,
    encoding: "utf-8",
  });
  const built = readFileSync(join(folder, "dist/page.js"), "utf-8");

  expect(run.stderr).toBe("");
  expect(built).toContain(`"data-rt": "${stampOf(PAGE)}"`);
  expect(built.match(/data-rt/gu)).toHaveLength(1);
  expect(built).toContain("Pricing");
});
