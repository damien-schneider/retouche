import { createRequire } from "node:module";
import { join } from "node:path";

import { z } from "zod";

import type { StampOptions } from "../../stamp/stamp-source";
import {
  INSTALLED_PACKAGE,
  STAMPED_EXTENSIONS,
  STAMPED_FILE,
} from "../../stamp/stamped-files";

export type { StampOptions } from "../../stamp/stamp-source";

// Turbopack hands options over as JSON, which has no `undefined`.
function stampLoader({ components = [] }: StampOptions) {
  return {
    // By name: webpack and Turbopack both resolve it from the app, which depends on this package.
    loader: "retouche-dev/stamp-loader",
    options: { components: [...components] },
  };
}

function turbopackRule(options: StampOptions) {
  return {
    condition: { all: [{ not: "foreign" }, "production"] },
    loaders: [stampLoader(options)],
  };
}

function webpackRule(options: StampOptions) {
  return {
    enforce: "pre",
    exclude: INSTALLED_PACKAGE,
    test: STAMPED_FILE,
    use: [stampLoader(options)],
  };
}

const FIRST_NEXT_WITH_RULE_CONDITIONS = 16;

interface WebpackConfig {
  module: { rules: unknown[] };
}

interface WebpackContext {
  dev: boolean;
}

// TypeScript lets a method ask for more than its signature gives, but not a function: this is what
// lets Next.js's own type for the hook, whose context says more than `dev`, fit here.
declare abstract class WebpackOption {
  abstract hook(config: WebpackConfig, context: WebpackContext): WebpackConfig;
}

type WebpackHook = WebpackOption["hook"];

/**
 * The part of a Next.js config the stamps touch. `object` accepts a config with none of it:
 * TypeScript refuses one that shares no option with a type whose options are all optional.
 */
export type StampableConfig = object & {
  turbopack?: (object & { rules?: object }) | undefined;
  webpack?: WebpackHook | null | undefined;
};

type ConfigFunction<Args extends unknown[], Config> = (
  ...args: Args
) => Config | Promise<Config>;

const nextManifestSchema = z.object({
  version: z.string().transform((version) => Number.parseInt(version, 10)),
});

function installedNextMajor(): number | null {
  const fromApp = createRequire(join(process.cwd(), "package.json"));
  let path: string;
  try {
    path = fromApp.resolve("next/package.json");
  } catch {
    // `next build <folder>` runs outside the app.
    return null;
  }
  return nextManifestSchema.parse(fromApp(path)).version;
}

// Next 15 has another rule format, and refuses a whole config over one written for 16.
function hasRuleConditions(): boolean {
  const major = installedNextMajor();
  return major === null || major >= FIRST_NEXT_WITH_RULE_CONDITIONS;
}

// Turbopack runs the matching rules in order, and a stamp names the file as written: ours go first.
function rulesWithStamps(
  { turbopack }: StampableConfig,
  options: StampOptions
): object {
  const written = new Map<string, unknown>(
    Object.entries(turbopack?.rules ?? {})
  );
  const globs = new Set(STAMPED_EXTENSIONS.map((name) => `*.${name}`));
  const stamped = [...globs].map((glob): [string, unknown] => [
    glob,
    [turbopackRule(options), written.get(glob) ?? []].flat(),
  ]);
  const others = [...written].filter(([glob]) => !globs.has(glob));
  return Object.fromEntries([...stamped, ...others]);
}

function webpackWithStamps(
  hook: WebpackHook | null | undefined,
  options: StampOptions
): WebpackHook {
  return (webpackConfig, context) => {
    const config = hook ? hook(webpackConfig, context) : webpackConfig;
    if (!context.dev) {
      // Webpack runs the last matching rule first.
      config.module.rules.push(webpackRule(options));
    }
    return config;
  };
}

function configWithStamps<Config extends StampableConfig>(
  config: Config,
  options: StampOptions
): Config {
  const webpack = webpackWithStamps(config.webpack, options);
  if (!hasRuleConditions()) {
    return { ...config, webpack };
  }
  const turbopack = {
    ...config.turbopack,
    rules: rulesWithStamps(config, options),
  };
  return { ...config, turbopack, webpack };
}

function isConfigFunction<Args extends unknown[], Config extends object>(
  config: Config | ConfigFunction<Args, Config>
): config is ConfigFunction<Args, Config> {
  return typeof config === "function";
}

/** Marks every element of a production build with the source line it comes from, for live recordings. */
export function withRetoucheStamps<
  Args extends unknown[],
  Config extends StampableConfig,
>(
  config: ConfigFunction<Args, Config>,
  options?: StampOptions
): (...args: Args) => Promise<Config>;
export function withRetoucheStamps<Config extends StampableConfig>(
  config: Config,
  options?: StampOptions
): Config;
export function withRetoucheStamps(
  config: StampableConfig | ConfigFunction<unknown[], StampableConfig>,
  options: StampOptions = {}
): StampableConfig | ConfigFunction<unknown[], StampableConfig> {
  return isConfigFunction(config)
    ? async (...args) => configWithStamps(await config(...args), options)
    : configWithStamps(config, options);
}
