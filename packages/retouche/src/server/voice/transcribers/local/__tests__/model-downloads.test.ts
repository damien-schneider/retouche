// @vitest-environment node
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { http, HttpResponse } from "msw";
import { afterAll, describe, expect, it } from "vitest";

import { network } from "../../../../../client/testing/network";
import {
  type VoiceModelLine,
  voiceModelLineSchema,
} from "../../../../../voice/transcription-wire";
import type { LocalTier, ModelPart } from "../local-catalog";
import { ModelDownloads } from "../model-downloads";

const sandbox = mkdtempSync(join(tmpdir(), "retouche-model-downloads-"));

afterAll(() => {
  rmSync(sandbox, { force: true, recursive: true });
});

function sha256(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function packed(name: string): Buffer {
  const source = mkdtempSync(join(sandbox, "source-"));
  mkdirSync(join(source, "package"));
  writeFileSync(join(source, "package", "engine.js"), `// ${name}`);
  const archive = join(source, "engine.tgz");
  execFileSync("tar", ["-czf", archive, "-C", source, "package"]);
  return readFileSync(archive);
}

function served(name: string, bytes: Buffer, isArchive: boolean): ModelPart {
  const url = `https://models.test/${name}`;
  network.use(http.get(url, () => new HttpResponse(new Uint8Array(bytes))));
  return {
    bytes: bytes.length,
    isArchive,
    path: name,
    sha256: sha256(bytes),
    url,
  };
}

function tier(id: LocalTier["id"], parts: ModelPart[]): LocalTier {
  return {
    engine: "voxtral",
    id,
    model: "Test",
    name: `Model ${id}`,
    parts,
    weights: "",
  };
}

async function linesOf(
  stream: ReadableStream<Uint8Array>
): Promise<VoiceModelLine[]> {
  const text = await new Response(stream).text();
  return text
    .trim()
    .split("\n")
    .map((line) => voiceModelLineSchema.parse(JSON.parse(line)));
}

function downloadsIn(tiers: LocalTier[]) {
  const folder = mkdtempSync(join(sandbox, "models-"));
  return { downloads: new ModelDownloads(folder, tiers), folder };
}

function follow(
  downloads: ModelDownloads,
  chosen: LocalTier
): ReadableStream<Uint8Array> {
  const followed = downloads.follow(chosen);
  if (!followed.ok) {
    throw new Error(followed.error);
  }
  return followed.value;
}

describe("downloading a local model", () => {
  it("fetches every part, unpacks archives, says how far it got, and lists the model as ready", async () => {
    const engine = served("engine", packed("engine"), true);
    const weights = served("weights.bin", Buffer.from("weights"), false);
    const small = tier("local-small", [engine, weights]);
    const { downloads, folder } = downloadsIn([small]);
    const before = await downloads.listed();

    const lines = await linesOf(follow(downloads, small));

    expect(before[0]).toMatchObject({
      download: engine.bytes + 7,
      state: "missing",
    });
    expect(lines.at(0)).toMatchObject({ kind: "progress", received: 0 });
    expect(lines.at(-1)).toStrictEqual({ kind: "done" });
    expect(readFileSync(join(folder, "engine", "engine.js"), "utf-8")).toBe(
      "// engine"
    );
    expect(readFileSync(join(folder, "weights.bin"), "utf-8")).toBe("weights");
    await expect(downloads.listed()).resolves.toMatchObject([
      { download: 0, id: "local-small", state: "ready" },
    ]);
  });
});

describe("a local model download that goes wrong", () => {
  it("keeps nothing from a file that comes back different, and says it came back damaged", async () => {
    const weights = {
      ...served("weights.bin", Buffer.from("weights"), false),
      sha256: sha256(Buffer.from("other")),
    };
    const small = tier("local-small", [weights]);
    const { downloads, folder } = downloadsIn([small]);

    const lines = await linesOf(follow(downloads, small));

    expect(lines.at(-1)).toStrictEqual({
      error: "Model local-small came back damaged: try again.",
      kind: "failed",
    });
    expect(existsSync(join(folder, "weights.bin"))).toBeFalsy();
    await expect(downloads.listed()).resolves.toMatchObject([
      { state: "missing" },
    ]);
  });

  it("names the model and the reason when the server refuses the file", async () => {
    network.use(
      http.get(
        "https://models.test/gone",
        () => new HttpResponse(null, { status: 404 })
      )
    );
    const small = tier("local-small", [
      {
        bytes: 1,
        isArchive: false,
        path: "gone",
        sha256: "",
        url: "https://models.test/gone",
      },
    ]);
    const { downloads } = downloadsIn([small]);

    const lines = await linesOf(follow(downloads, small));

    expect(lines.at(-1)).toStrictEqual({
      error:
        "Retouche couldn’t download Model local-small (the server answered 404): check the network and try again.",
      kind: "failed",
    });
  });
});

function endless(name: string): ModelPart {
  const url = `https://models.test/${name}`;
  network.use(
    http.get(url, () => {
      const body = new ReadableStream<Uint8Array>({
        start: (controller) => {
          controller.enqueue(new Uint8Array(64));
        },
      });
      return new HttpResponse(body);
    })
  );
  return { bytes: 1000, isArchive: false, path: name, sha256: "", url };
}

describe("while a local model downloads", () => {
  it("stops when cancelled, keeps nothing, and lists the model as missing", async () => {
    const small = tier("local-small", [endless("slow.bin")]);
    const { downloads, folder } = downloadsIn([small]);
    const lines = linesOf(follow(downloads, small));
    await expect(downloads.listed()).resolves.toMatchObject([
      { state: "downloading" },
    ]);

    await downloads.cancel("local-small");

    await expect(downloads.listed()).resolves.toMatchObject([
      { state: "missing" },
    ]);
    expect(existsSync(join(folder, "slow.bin"))).toBeFalsy();
    await expect(lines).resolves.toContainEqual({ kind: "cancelled" });
  });

  it("refuses to start another model, and lets a second follower join the same one", async () => {
    const small = tier("local-small", [endless("slow.bin")]);
    const large = tier("local-large", [endless("other.bin")]);
    const { downloads } = downloadsIn([small, large]);
    const first = linesOf(follow(downloads, small));

    const joined = downloads.follow(small);
    const other = downloads.follow(large);
    await downloads.cancel("local-small");

    expect(joined.ok).toBeTruthy();
    expect(other).toStrictEqual({
      error:
        "Retouche is downloading Model local-small: wait for it, or cancel it first.",
      ok: false,
      status: 409,
    });
    await expect(first).resolves.toContainEqual({ kind: "cancelled" });
  });
});

describe("two dev servers downloading into the same folder", () => {
  it("leaves the other server's unfinished files alone, and clears those of a server that is gone", async () => {
    const small = tier("local-small", [
      served("weights.bin", Buffer.from("weights"), false),
    ]);
    const { downloads, folder } = downloadsIn([small]);
    const live = join(folder, ".downloads", `${process.pid}-aa`);
    const dead = join(folder, ".downloads", "999999999-bb");
    mkdirSync(join(folder, ".downloads"));
    writeFileSync(live, "half");
    writeFileSync(dead, "half");

    await linesOf(follow(downloads, small));

    expect([existsSync(live), existsSync(dead)]).toStrictEqual([true, false]);
  });

  it("finishes when the other server unpacked the same archive first", async () => {
    const engine = served("engine", packed("engine"), true);
    const small = tier("local-small", [engine]);
    const { downloads, folder } = downloadsIn([small]);
    network.use(
      http.get(engine.url, () => {
        mkdirSync(join(folder, "engine"));
        writeFileSync(join(folder, "engine", "engine.js"), "// first");
      })
    );

    const lines = await linesOf(follow(downloads, small));

    expect(lines.at(-1)).toStrictEqual({ kind: "done" });
  });
});

describe("deleting a local model", () => {
  it("keeps the parts a model still downloading needs", async () => {
    const shared = served("engine", packed("engine"), true);
    const medium = tier("local-medium", [shared]);
    const large = tier("local-large", [shared, endless("slow.bin")]);
    const { downloads, folder } = downloadsIn([medium, large]);
    await linesOf(follow(downloads, medium));
    const lines = linesOf(follow(downloads, large));

    await downloads.remove(medium);
    await downloads.cancel("local-large");
    await lines;

    expect(existsSync(join(folder, "engine"))).toBeTruthy();
  });

  it("keeps the parts another downloaded model still needs", async () => {
    const shared = served("engine", packed("engine"), true);
    const medium = tier("local-medium", [
      shared,
      served("q2.bin", Buffer.from("q2"), false),
    ]);
    const large = tier("local-large", [
      shared,
      served("q4.bin", Buffer.from("q4"), false),
    ]);
    const { downloads, folder } = downloadsIn([medium, large]);
    await linesOf(follow(downloads, medium));
    await linesOf(follow(downloads, large));

    await downloads.remove(medium);

    expect(existsSync(join(folder, "q2.bin"))).toBeFalsy();
    expect(existsSync(join(folder, "engine"))).toBeTruthy();
    await expect(downloads.listed()).resolves.toMatchObject([
      { download: 2, state: "missing" },
      { download: 0, state: "ready" },
    ]);
  });
});
