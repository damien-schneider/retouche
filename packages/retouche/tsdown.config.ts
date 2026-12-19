import babel from "@rolldown/plugin-babel";
import { esmExternalRequirePlugin } from "rolldown/plugins";
import { defineConfig } from "tsdown";

import { REACT_COMPILER } from "./react-compiler.ts";

export default defineConfig({
  deps: { neverBundle: ["react-dom", "vite", /^node:/] },
  dts: true,
  entry: {
    bun: "src/server/adapters/bun.ts",
    cli: "src/cli.ts",
    config: "src/rules/define-config.ts",
    "hand-arrow": "src/hand-arrow.ts",
    index: "src/retouche.tsx",
    instrument: "src/instrument.ts",
    next: "src/server/adapters/next.ts",
    theme: "src/theme.ts",
    vite: "src/server/adapters/vite.ts",
  },
  format: "esm",
  // The overlay's font ships inside the bundle: no request, no host setup.
  loader: { ".woff2": "dataurl" },
  platform: "neutral",
  plugins: [
    babel({ plugins: [REACT_COMPILER] }),
    // Base UI bundles use-sync-external-store, CommonJS that requires react.
    esmExternalRequirePlugin({ external: [/^react(?:$|\/)/u] }),
  ],
  inputOptions: {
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
});
