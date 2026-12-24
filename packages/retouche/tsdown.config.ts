import babel from "@rolldown/plugin-babel";
import { esmExternalRequirePlugin } from "rolldown/plugins";
import { defineConfig, type UserConfig } from "tsdown";

import { REACT_COMPILER } from "./react-compiler.ts";

const LIBRARY: UserConfig = {
  deps: { neverBundle: ["react-dom", "vite", /^node:/] },
  dts: true,
  entry: {
    bun: "src/server/adapters/bun.ts",
    cli: "src/cli.ts",
    config: "src/rules/define-config.ts",
    "hand-arrow": "src/hand-arrow.ts",
    index: "src/retouche.tsx",
    instrument: "src/instrument.ts",
    live: "src/live/retouche-live.tsx",
    "live-route": "src/server/live/route/live-route.ts",
    next: "src/server/adapters/next.ts",
    "next-config": "src/server/adapters/next-config.ts",
    theme: "src/theme.ts",
    vite: "src/server/adapters/vite.ts",
  },
  format: "esm",
  platform: "neutral",
  plugins: [
    babel({ plugins: [REACT_COMPILER] }),
    // Base UI bundles use-sync-external-store, CommonJS that requires react.
    esmExternalRequirePlugin({ external: [/^react(?:$|\/)/u] }),
  ],
  inputOptions: {
    // @babel/parser names its entry in "main" alone, which a neutral build ignores.
    resolve: { mainFields: ["module", "main"] },
    onLog(level, log, handler) {
      const isDependencyDirective =
        log.code === "MODULE_LEVEL_DIRECTIVE" &&
        log.id?.includes("node_modules") === true;
      if (!isDependencyDirective) {
        handler(level, log);
      }
    },
  },
  treeshake: {
    moduleSideEffects: [{ sideEffects: false, test: /[\\/]bippy[\\/]/ }],
  },
};

// CommonJS: Turbopack loads a loader with `require`, which Node 20.9 refuses for an ES module.
const STAMP_LOADER: UserConfig = {
  clean: false,
  dts: false,
  entry: { "stamp-loader": "src/stamp/stamp-loader.ts" },
  format: "cjs",
  platform: "node",
};

export default defineConfig([LIBRARY, STAMP_LOADER]);
