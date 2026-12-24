import { existsSync } from "node:fs";
import { join } from "node:path";

import type { VoiceSite } from "../../../protocol";
import { type HostElement, hostElements } from "../../../stamp/host-elements";
import { readStamp } from "../../../stamp/stamp";
import {
  type ProjectRoots,
  resolveProjectRoots,
} from "../../source/project-roots";
import { GitRepository } from "./git-repository";
import { type BlobPlace, RepositorySnapshot } from "./repository-snapshot";

const DEPLOYED_LINES = 6;
const DEPLOYED_CHARS = 600;
// One session names the same few files in hundreds of moments, while the agent edits them.
const SNAPSHOT_MS = 2000;
const LINE_BREAK = /\r?\n/u;
const INDENT = /^[\t ]*/u;

export interface ResolvedElement {
  around: VoiceSite[];
  callSite: VoiceSite | null;
  component: string | null;
}

export interface StampResolver {
  /** False when `root` is in no Git repository: every stamp then resolves to nothing. */
  isRepository: boolean;
  /** `stamps` holds the element's own, or null when it has none, then those of the elements around it. */
  resolve: (stamps: readonly (string | null)[]) => Promise<ResolvedElement>;
}

/** A file as it was built. It never changes, only where it is found does. */
interface Version {
  code: string;
  elements: HostElement[];
  path: string;
}

interface Written {
  component: string | null;
  site: VoiceSite;
}

function openingLines(code: string, { column, end, start }: HostElement) {
  const lineStart = start - column;
  const indent = INDENT.exec(code.slice(lineStart, start))?.[0].length ?? 0;
  const lines = code.slice(start, end).split(LINE_BREAK, DEPLOYED_LINES);
  return lines
    .map((text) =>
      text.slice(Math.min(indent, INDENT.exec(text)?.[0].length ?? 0))
    )
    .join("\n")
    .slice(0, DEPLOYED_CHARS);
}

class GitStampResolver implements StampResolver {
  readonly isRepository = true;
  readonly #git: GitRepository;
  readonly #roots: ProjectRoots;
  #snapshot: { takenAt: number; value: RepositorySnapshot } | null = null;
  readonly #versions = new Map<string, Version>();

  constructor(roots: ProjectRoots) {
    this.#git = new GitRepository(roots.workspaceRoot);
    this.#roots = roots;
  }

  async resolve(stamps: readonly (string | null)[]): Promise<ResolvedElement> {
    const [own, ...around] = await Promise.all(
      stamps.map(async (stamp) => await this.#written(stamp))
    );
    return {
      around: around.flatMap((written) =>
        written === null ? [] : [written.site]
      ),
      callSite: own?.site ?? null,
      component: own?.component ?? null,
    };
  }

  async #written(value: string | null): Promise<Written | null> {
    const stamp = value === null ? null : readStamp(value);
    if (stamp === null) {
      return null;
    }
    const { blob, index } = stamp;
    const known = this.#versions.get(blob);
    const place = await this.#currentSnapshot().place(
      blob,
      known?.path ?? null
    );
    if (place === null) {
      return null;
    }
    const isCurrent = place.file?.blob.startsWith(blob) === true;
    const version = await this.#version(blob, place, isCurrent);
    const element = version?.elements[index];
    if (version === null || element === undefined) {
      return null;
    }
    return {
      component: element.component,
      site: {
        absolutePath: place.file?.absolutePath ?? null,
        deployed: { code: openingLines(version.code, element), isCurrent },
        line: element.line,
        path: place.path,
      },
    };
  }

  async #version(
    blob: string,
    { file, path }: BlobPlace,
    isCurrent: boolean
  ): Promise<Version | null> {
    const known = this.#versions.get(blob);
    const code =
      known?.code ??
      (isCurrent && file !== null ? file.code : await this.#pastCode(blob));
    if (code === null) {
      return null;
    }
    const elements = known?.elements ?? hostElements(code, path) ?? [];
    const version = { code, elements, path };
    this.#versions.set(blob, version);
    return version;
  }

  async #pastCode(blob: string): Promise<string | null> {
    const oid = await this.#git.blob(blob);
    return oid === null ? null : await this.#git.contents(oid);
  }

  #currentSnapshot(): RepositorySnapshot {
    const now = Date.now();
    if (this.#snapshot === null || now - this.#snapshot.takenAt > SNAPSHOT_MS) {
      const value = new RepositorySnapshot(this.#git, this.#roots);
      this.#snapshot = { takenAt: now, value };
    }
    return this.#snapshot.value;
  }
}

/** Finds the source lines behind the stamps of a deployed page, in the repository `root` is in. */
export function createStampResolver(root: string): StampResolver {
  const roots = resolveProjectRoots(root);
  return existsSync(join(roots.workspaceRoot, ".git"))
    ? new GitStampResolver(roots)
    : {
        isRepository: false,
        resolve: async () =>
          await Promise.resolve({
            around: [],
            callSite: null,
            component: null,
          }),
      };
}
