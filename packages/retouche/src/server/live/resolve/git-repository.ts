import { spawn } from "node:child_process";
import { once } from "node:events";
import { text } from "node:stream/consumers";

const MAX_SOURCE_BYTES = 8 * 1024 * 1024;

/** How long the list of versions a partial clone lacks is good for: a fetch adds to it. */
const MISSING_MS = 30_000;

// Starts each commit in the history. No file can have this path.
const COMMIT = "//";

const INDEX_ENTRY = /^\d+ (?<oid>[0-9a-f]+) \d\t(?<path>.+)$/su;
const BLOB_CHECK = /^(?<oid>[0-9a-f]+) blob (?<size>\d+)$/u;
const CHANGE = /^:\d+ \d+ (?<before>[0-9a-f]+) (?<after>[0-9a-f]+) /u;

export interface TrackedFile {
  oid: string;
  path: string;
}

function nulSeparated(output: string): string[] {
  return output.split("\0").filter((entry) => entry !== "");
}

/** The hash in an answer of `cat-file --batch-check`, when it is a blob of a readable size. */
function sourceBlob(answer: string, prefix: string): string | null {
  const { oid, size } = BLOB_CHECK.exec(answer.trim())?.groups ?? {};
  // A branch can be named like a hash, and Git reads the name first.
  return oid?.startsWith(prefix) === true && Number(size) <= MAX_SOURCE_BYTES
    ? oid
    : null;
}

function newestPaths(history: string, oid: string): string[] {
  const fields = nulSeparated(history);
  const added: string[] = [];
  const removed: string[] = [];
  for (const [index, field] of fields.entries()) {
    if (field === COMMIT && added.length + removed.length > 0) {
      break;
    }
    const change = CHANGE.exec(field.trimStart())?.groups;
    const path = fields[index + 1];
    if (path !== undefined && change?.after === oid) {
      added.push(path);
    } else if (path !== undefined && change?.before === oid) {
      removed.push(path);
    }
  }
  return added.length > 0 ? added : removed;
}

function leaveToExitCode(): void {
  // Git can exit before it is written to. Its exit code then says whether that was a failure.
}

interface GitAnswer {
  exitCode: number | null;
  output: string;
  problem: string;
}

/**
 * Reads a repository, with paths relative to its root. The one thing it can add is a file version
 * that a partial clone left on its remote.
 */
export class GitRepository {
  #missing: { at: number; objects: Promise<string[]> } | null = null;
  readonly #root: string;

  constructor(root: string) {
    this.#root = root;
  }

  async #run(
    args: string[],
    { env = {}, input = "" }: { env?: NodeJS.ProcessEnv; input?: string } = {}
  ): Promise<GitAnswer> {
    const child = spawn("git", args, {
      cwd: this.#root,
      env: { ...process.env, GIT_OPTIONAL_LOCKS: "0", ...env },
    });
    child.stdin.on("error", leaveToExitCode).end(input);
    const [output, problem] = await Promise.all([
      text(child.stdout),
      text(child.stderr),
      once(child, "close"),
    ]);
    return { exitCode: child.exitCode, output, problem };
  }

  async #git(args: string[], input = ""): Promise<string> {
    const { exitCode, output, problem } = await this.#run(args, {
      // In a partial clone, a walk through history would download every version it passes.
      env: { GIT_NO_LAZY_FETCH: "1" },
      input,
    });
    if (exitCode !== 0) {
      throw new Error(`git ${args.join(" ")} failed: ${problem.trim()}`);
    }
    return output;
  }

  /** The blob whose hash starts with `prefix`, or null when there is none, or several. */
  async blob(prefix: string): Promise<string | null> {
    const answer = await this.#git(
      ["-c", "core.disambiguate=blob", "cat-file", "--batch-check"],
      `${prefix}\n`
    );
    return sourceBlob(answer, prefix) ?? (await this.#remoteBlob(prefix));
  }

  async #isPartialClone(): Promise<boolean> {
    const promisors = await this.#run([
      "config",
      "--get-regexp",
      String.raw`^remote\..*\.promisor$`,
    ]);
    return promisors.output !== "";
  }

  // It walks the whole history, and one session can name many versions that are nowhere.
  async #missingObjects(): Promise<string[]> {
    const now = Date.now();
    if (this.#missing === null || now - this.#missing.at > MISSING_MS) {
      this.#missing = { at: now, objects: this.#listMissing() };
    }
    return await this.#missing.objects;
  }

  async #listMissing(): Promise<string[]> {
    const objects = await this.#git([
      "rev-list",
      "--all",
      "--objects",
      "--no-object-names",
      "--missing=print",
    ]);
    return objects.split("\n").filter((line) => line.startsWith("?"));
  }

  /** The same for a version a partial clone knows of, but never downloaded. */
  async #remoteBlob(prefix: string): Promise<string | null> {
    if (!(await this.#isPartialClone())) {
      return null;
    }
    const objects = await this.#missingObjects();
    const missing = objects.filter((line) => line.startsWith(`?${prefix}`));
    const [oid] = missing;
    if (oid === undefined || missing.length > 1) {
      return null;
    }
    // Reading its size downloads it. Offline, the version is as good as unknown.
    const { output } = await this.#run(["cat-file", "--batch-check"], {
      env: { GIT_TERMINAL_PROMPT: "0" },
      input: `${oid.slice(1)}\n`,
    });
    return sourceBlob(output, prefix);
  }

  async contents(oid: string): Promise<string> {
    return await this.#git(["cat-file", "blob", oid]);
  }

  /** The index: what HEAD holds, and what is staged on top of it. */
  async trackedFiles(): Promise<TrackedFile[]> {
    const listing = await this.#git(["ls-files", "--stage", "-z"]);
    return nulSeparated(listing).flatMap((entry) => {
      const { oid, path } = INDEX_ENTRY.exec(entry)?.groups ?? {};
      return oid === undefined || path === undefined ? [] : [{ oid, path }];
    });
  }

  async workingPaths(): Promise<string[]> {
    return nulSeparated(
      await this.#git([
        "ls-files",
        "--cached",
        "--others",
        "--exclude-standard",
        "-z",
      ])
    );
  }

  /** Where the newest commit that added or removed the blob had it. */
  async pathsInHistory(oid: string): Promise<string[]> {
    // Git reads every version it compares when it filters by object, so a partial clone would
    // have to download them all: there, the whole list is filtered here.
    const filter = (await this.#isPartialClone())
      ? []
      : ["--max-count=1", `--find-object=${oid}`];
    const history = await this.#git([
      "log",
      "--all",
      // A conflict's resolution is written by the merge itself.
      "-m",
      ...filter,
      "--no-renames",
      "--no-abbrev",
      `--format=tformat:${COMMIT}`,
      "--raw",
      "-z",
    ]);
    return newestPaths(history, oid);
  }
}
