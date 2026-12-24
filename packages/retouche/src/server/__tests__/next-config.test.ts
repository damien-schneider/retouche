// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  type StampableConfig,
  withRetoucheStamps,
} from "../adapters/next-config";

const SVG_RULE = { as: "*.js", loaders: ["@svgr/webpack"] };
const OWN_RULE = { condition: "browser", loaders: ["own-loader"] };

function rulesOf(config: StampableConfig) {
  return new Map<string, unknown>(
    Object.entries(config.turbopack?.rules ?? {})
  );
}

function webpackRules(config: StampableConfig, dev: boolean): unknown[] {
  const { webpack } = withRetoucheStamps(config);
  return webpack?.({ module: { rules: [] } }, { dev }).module.rules ?? [];
}

const STAMP_RULE: unknown = expect.objectContaining({
  use: [{ loader: "retouche-dev/stamp-loader" }],
});
const STAMP_TURBOPACK_RULE: unknown = expect.objectContaining({
  loaders: ["retouche-dev/stamp-loader"],
});

describe("an app that already has Turbopack rules", () => {
  it.each([
    ["one rule", OWN_RULE, [OWN_RULE]],
    ["several rules", [OWN_RULE, SVG_RULE], [OWN_RULE, SVG_RULE]],
    ["a list of loaders", ["a-loader", "b-loader"], ["a-loader", "b-loader"]],
  ])("runs the stamps before %s", (_case, written, kept) => {
    const rules = rulesOf(
      withRetoucheStamps({
        turbopack: { rules: { "*.svg": SVG_RULE, "*.tsx": written } },
      })
    );

    expect(rules.get("*.svg")).toStrictEqual(SVG_RULE);
    expect(rules.get("*.tsx")).toStrictEqual([STAMP_TURBOPACK_RULE, ...kept]);
  });

  it("keeps the rest of the config", () => {
    const config = { reactCompiler: true, turbopack: { root: "/repo" } };

    expect(withRetoucheStamps(config)).toMatchObject(config);
  });
});

describe("an app built with webpack", () => {
  it("runs the app's own hook too", () => {
    const own = { loader: "own-loader" };
    const config: StampableConfig = {
      webpack: ({ module }) => ({ module: { rules: [...module.rules, own] } }),
    };

    expect(webpackRules(config, false)).toStrictEqual([own, STAMP_RULE]);
  });

  it("stamps production builds only", () => {
    expect(webpackRules({}, false)).toStrictEqual([STAMP_RULE]);
    expect(webpackRules({}, true)).toStrictEqual([]);
  });
});

it("accepts a config written as a function", async () => {
  const configFor = withRetoucheStamps((phase: string) => ({ env: { phase } }));
  const config = await configFor("phase-production-build");

  expect(config.env).toStrictEqual({ phase: "phase-production-build" });
  expect(rulesOf(config).has("*.tsx")).toBeTruthy();
});
