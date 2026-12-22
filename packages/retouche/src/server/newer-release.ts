import { z } from "zod";

import { RETOUCHE_PACKAGE, RETOUCHE_VERSION } from "../protocol";

const DIST_TAGS_URL = `https://registry.npmjs.org/-/package/${RETOUCHE_PACKAGE}/dist-tags`;

const FETCH_TIMEOUT_MS = 5000;

// Every page load asks the route; npm hears from a dev server at most once an hour.
const FRESH_MS = 60 * 60 * 1000;

// Build metadata after `+` never orders releases, so it is matched and ignored.
const SEMVER =
  /^(?<major>\d+)\.(?<minor>\d+)\.(?<patch>\d+)(?<prerelease>-[\w.-]+)?(?:\+[\w.-]+)?$/u;

const distTagsSchema = z.object({ latest: z.string() });

interface Release {
  isPrerelease: boolean;
  major: number;
  minor: number;
  patch: number;
}

function releaseOf(version: string): Release | null {
  const parts = SEMVER.exec(version)?.groups;
  if (parts === undefined) {
    return null;
  }
  return {
    isPrerelease: parts.prerelease !== undefined,
    major: Number(parts.major),
    minor: Number(parts.minor),
    patch: Number(parts.patch),
  };
}

const VERSION_PARTS = ["major", "minor", "patch"] as const;

function isNewer(candidate: Release, running: Release): boolean {
  for (const part of VERSION_PARTS) {
    if (candidate[part] !== running[part]) {
      return candidate[part] > running[part];
    }
  }
  return running.isPrerelease && !candidate.isPrerelease;
}

async function fetchLatest(): Promise<string | null> {
  try {
    const response = await fetch(DIST_TAGS_URL, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    const tags = distTagsSchema.safeParse(
      response.ok ? await response.json() : null
    );
    return tags.success ? tags.data.latest : null;
  } catch {
    // Offline or npm down: the release stays unknown, and the overlay claims nothing.
    return null;
  }
}

async function fetchNewerRelease(): Promise<string | null> {
  const latest = await fetchLatest();
  const candidate = latest === null ? null : releaseOf(latest);
  const running = releaseOf(RETOUCHE_VERSION);
  return candidate && running && isNewer(candidate, running) ? latest : null;
}

export function createReleaseCheck(): () => Promise<string | null> {
  let check: { newer: Promise<string | null>; startedAt: number } | null = null;
  return async () => {
    if (check === null || Date.now() - check.startedAt >= FRESH_MS) {
      check = { newer: fetchNewerRelease(), startedAt: Date.now() };
    }
    return await check.newer;
  };
}
