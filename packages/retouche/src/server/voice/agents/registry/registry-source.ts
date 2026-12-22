import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

import { voiceIdSchema } from "../../../../protocol";
import type { RouteEnv } from "../../../options";
import { replacePrivateFile, userDataFolder } from "../../user-folders";

const REGISTRY_URL =
  "https://cdn.agentclientprotocol.com/registry/v1/latest/registry.json";

const OFF = "off";

const CACHE_FILE = "acp-registry.json";

const FRESH_MS = 24 * 60 * 60 * 1000;

const FETCH_TIMEOUT_MS = 5000;

const RETRY_MS = 5 * 60 * 1000;

const NO_ENTRIES: RegistryEntry[] = [];

const launchFields = {
  args: z.array(z.string()).default([]),
  env: z.record(z.string(), z.string()).default({}),
};

const binaryTargetSchema = z.object({
  ...launchFields,
  cmd: z.string().min(1),
});

const npxSchema = z.object({ ...launchFields, package: z.string().min(1) });

const httpUrlSchema = z.url({ protocol: /^https?$/ });

const linkSchema = z
  .unknown()
  .transform((value) => httpUrlSchema.safeParse(value).data)
  .optional();

const entrySchema = z.object({
  description: z.string().default(""),
  distribution: z.object({
    binary: z.record(z.string(), binaryTargetSchema).optional(),
    npx: npxSchema.optional(),
  }),
  id: voiceIdSchema,
  name: z.string().trim().min(1),
  repository: linkSchema,
  website: linkSchema,
});

export type RegistryEntry = z.infer<typeof entrySchema>;

const registrySchema = z.object({ agents: z.array(z.unknown()) });

type Registry = z.infer<typeof registrySchema>;

const cacheSchema = z.object({
  fetchedAt: z.number(),
  registry: registrySchema,
  url: z.string().default(REGISTRY_URL),
});

interface Cached {
  entries: RegistryEntry[];
  fetchedAt: number;
}

interface Location {
  cachePath: string;
  url: string;
}

export interface RegistrySource {
  entries: () => Promise<RegistryEntry[]>;
}

function entriesOf(registry: Registry): RegistryEntry[] {
  return registry.agents.flatMap((agent) => {
    const parsed = entrySchema.safeParse(agent);
    return parsed.success ? [parsed.data] : [];
  });
}

function locationOf(env: RouteEnv): Location | null {
  const setting = env.RETOUCHE_ACP_REGISTRY?.trim() ?? "";
  const folder = userDataFolder(env);
  if (folder === null || setting.toLowerCase() === OFF) {
    return null;
  }
  return {
    cachePath: join(folder, CACHE_FILE),
    url: setting === "" ? REGISTRY_URL : setting,
  };
}

async function readCache(location: Location): Promise<Cached | null> {
  try {
    const parsed = cacheSchema.safeParse(
      JSON.parse(await readFile(location.cachePath, "utf-8"))
    );
    // A registry kept from another URL is not the one the developer points at.
    return parsed.success && parsed.data.url === location.url
      ? {
          entries: entriesOf(parsed.data.registry),
          fetchedAt: parsed.data.fetchedAt,
        }
      : null;
  } catch {
    return null;
  }
}

async function download(url: string): Promise<Registry | null> {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) {
      return null;
    }
    const parsed = registrySchema.safeParse(await response.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

async function refresh(
  location: Location,
  cached: Promise<Cached | null>
): Promise<RegistryEntry[] | null> {
  const cache = await cached;
  if (cache !== null && Date.now() - cache.fetchedAt < FRESH_MS) {
    return null;
  }
  const registry = await download(location.url);
  if (registry === null) {
    return null;
  }
  const saved = JSON.stringify({
    fetchedAt: Date.now(),
    registry,
    url: location.url,
  });
  await replacePrivateFile(location.cachePath, saved).catch(() => null);
  return entriesOf(registry);
}

export function createRegistrySource(env: RouteEnv): RegistrySource {
  const location = locationOf(env);
  if (location === null) {
    return { entries: async () => await Promise.resolve(NO_ENTRIES) };
  }
  const cached = readCache(location);
  let fetched: RegistryEntry[] | null = null;
  let askedAt = 0;
  const ask = async (): Promise<void> => {
    askedAt = Date.now();
    fetched = await refresh(location, cached);
  };
  void ask();
  return {
    entries: async () => {
      const cache = await cached;
      // A dev server started offline gets the registry once it is back online.
      if (fetched === null && Date.now() - askedAt >= RETRY_MS) {
        void ask();
      }
      return fetched ?? cache?.entries ?? NO_ENTRIES;
    },
  };
}
