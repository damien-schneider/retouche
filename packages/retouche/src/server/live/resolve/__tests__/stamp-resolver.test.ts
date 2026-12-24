// @vitest-environment node
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createStampResolver } from "../stamp-resolver";
import {
  createRepository,
  stampOf,
  stampsOf,
  type TestRepository,
} from "./git-fixture";

const NOTHING = { around: [], callSite: null, component: null };

const SAVE_LINES = [
  "export function Save() {",
  "  return (",
  "    <form>",
  "      <button",
  '        type="submit"',
  "      >",
  "        Save",
  "      </button>",
  "    </form>",
  "  );",
  "}",
  "",
];
const SAVE = SAVE_LINES.join("\n");
const SAVE_BUTTON = stampOf(SAVE, 1);
const BUTTON_AS_DEPLOYED = '<button\n  type="submit"\n>\n  Save\n</button>';
const CHANGED = `// A new first line\n${SAVE}`;

let repository: TestRepository;

beforeEach(() => {
  repository = createRepository();
});

afterEach(() => {
  vi.useRealTimers();
  rmSync(repository.root, { force: true, recursive: true });
});

async function resolve(...stamps: (string | null)[]) {
  return await createStampResolver(repository.root).resolve(stamps);
}

describe("a file that is still as deployed", () => {
  it("gives the line, the component and the opening lines", async () => {
    repository.write("src/save.tsx", SAVE);
    repository.commit();

    await expect(resolve(SAVE_BUTTON)).resolves.toStrictEqual({
      around: [],
      callSite: {
        absolutePath: join(repository.root, "src/save.tsx"),
        deployed: { code: BUTTON_AS_DEPLOYED, isCurrent: true },
        line: 4,
        path: "src/save.tsx",
      },
      component: "Save",
    });
  });

  it("finds every element of a real file on its own line", async () => {
    const code = readFileSync("src/client/panel/panel.tsx", "utf-8");
    repository.write("panel.tsx", code);
    repository.commit();
    const lines = code.split("\n");
    const stamps = stampsOf(code);
    const resolver = createStampResolver(repository.root);
    const sites = await Promise.all(
      stamps.map(async (stamp) => {
        const { callSite } = await resolver.resolve([stamp]);
        return callSite;
      })
    );

    expect(stamps.length).toBeGreaterThan(3);
    for (const site of sites) {
      const [opening = "missing"] = site?.deployed?.code.split("\n") ?? [];

      expect(opening).toMatch(/^<[a-z]/u);
      expect(lines[(site?.line ?? 0) - 1]).toContain(opening);
    }
  });
});

describe("the code it quotes", () => {
  it("reads a checkout with Windows line breaks", async () => {
    repository.git("config", "core.autocrlf", "true");
    repository.write("save.tsx", SAVE.replaceAll("\n", "\r\n"));
    repository.commit();

    const { callSite } = await resolve(SAVE_BUTTON);

    expect(callSite).toMatchObject({
      deployed: { code: BUTTON_AS_DEPLOYED, isCurrent: true },
      line: 4,
    });
  });

  it("quotes no more than six lines and 600 characters", async () => {
    const long = `x = <p>\n${"a\n".repeat(20)}</p>`;
    const wide = `x = <p title="${"a".repeat(2000)}" />`;
    repository.write("long.tsx", long);
    repository.write("wide.tsx", wide);

    const { around, callSite } = await resolve(stampOf(long), stampOf(wide));

    expect(callSite?.deployed?.code.split("\n")).toHaveLength(6);
    expect(around[0]?.deployed?.code).toHaveLength(600);
  });
});

describe("a file that is no longer as deployed", () => {
  it("quotes the deployed code of a file changed since", async () => {
    repository.write("save.tsx", SAVE);
    repository.commit();
    repository.write("save.tsx", CHANGED);
    repository.commit();

    const { callSite } = await resolve(SAVE_BUTTON);

    expect(callSite).toStrictEqual({
      absolutePath: join(repository.root, "save.tsx"),
      deployed: { code: BUTTON_AS_DEPLOYED, isCurrent: false },
      line: 4,
      path: "save.tsx",
    });
  });

  it("sees an edit that is not committed", async () => {
    repository.write("save.tsx", SAVE);
    repository.commit();
    repository.write("save.tsx", CHANGED);

    const { callSite } = await resolve(SAVE_BUTTON);

    expect(callSite?.deployed?.isCurrent).toBeFalsy();
  });

  it("notices an edit made after its first answer", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    repository.write("save.tsx", SAVE);
    repository.commit();
    const resolver = createStampResolver(repository.root);
    const before = await resolver.resolve([SAVE_BUTTON]);
    repository.write("save.tsx", CHANGED);
    vi.advanceTimersByTime(60_000);
    const after = await resolver.resolve([SAVE_BUTTON]);

    expect(before.callSite?.deployed?.isCurrent).toBeTruthy();
    expect(after.callSite?.deployed).toStrictEqual({
      code: BUTTON_AS_DEPLOYED,
      isCurrent: false,
    });
  });
});

describe("a file that is no longer where it was", () => {
  it.each(["committed", "not committed"])(
    "follows a file moved since, %s",
    async (state) => {
      repository.write("old/save.tsx", SAVE);
      repository.commit();
      mkdirSync(join(repository.root, "new"));
      renameSync(
        join(repository.root, "old/save.tsx"),
        join(repository.root, "new/save.tsx")
      );
      if (state === "committed") {
        repository.commit();
      }

      const { callSite } = await resolve(SAVE_BUTTON);

      expect(callSite).toMatchObject({
        absolutePath: join(repository.root, "new/save.tsx"),
        deployed: { isCurrent: true },
        path: "new/save.tsx",
      });
    }
  );

  it("has no path on disk for a file deleted since", async () => {
    repository.write("save.tsx", SAVE);
    repository.commit();
    repository.git("rm", "--quiet", "save.tsx");
    repository.write("other.tsx", "x = <p />");
    repository.commit();

    const { callSite } = await resolve(SAVE_BUTTON);

    expect(callSite).toStrictEqual({
      absolutePath: null,
      deployed: { code: BUTTON_AS_DEPLOYED, isCurrent: false },
      line: 4,
      path: "save.tsx",
    });
  });

  it("finds a version only another branch has", async () => {
    repository.write("save.tsx", CHANGED);
    repository.commit();
    repository.git("switch", "--quiet", "--create", "deployed");
    repository.write("save.tsx", SAVE);
    repository.commit();
    repository.git("switch", "--quiet", "-");

    const { callSite } = await resolve(SAVE_BUTTON);

    expect(callSite).toMatchObject({
      deployed: { isCurrent: false },
      path: "save.tsx",
    });
  });
});

describe("a partial clone", () => {
  let clone: string;

  beforeEach(() => {
    repository.write("save.tsx", SAVE);
    repository.commit();
    repository.write("save.tsx", CHANGED);
    repository.commit();
    repository.git("config", "uploadpack.allowFilter", "true");
    repository.git("config", "uploadpack.allowAnySHA1InWant", "true");
    clone = join(repository.root, "clone");
    const origin = pathToFileURL(repository.root).href;
    repository.git("clone", "--quiet", "--filter=blob:none", origin, clone);
  });

  it("downloads a deployed version it never had", async () => {
    const { callSite } = await createStampResolver(clone).resolve([
      SAVE_BUTTON,
    ]);

    expect(callSite).toMatchObject({
      deployed: { code: BUTTON_AS_DEPLOYED, isCurrent: false },
      path: "save.tsx",
    });
  });

  it("gives nothing when that version can't be downloaded", async () => {
    renameSync(
      join(repository.root, ".git"),
      join(repository.root, "unreachable")
    );

    await expect(
      createStampResolver(clone).resolve([SAVE_BUTTON])
    ).resolves.toStrictEqual(NOTHING);
  });
});

describe("a build made from code nobody committed", () => {
  it("finds the file on disk", async () => {
    repository.write("src/save.tsx", SAVE);

    const { callSite } = await resolve(SAVE_BUTTON);

    expect(callSite).toMatchObject({
      deployed: { isCurrent: true },
      line: 4,
      path: "src/save.tsx",
    });
  });

  it("does not look in ignored files", async () => {
    repository.write(".gitignore", "dist\n");
    repository.write("dist/save.tsx", SAVE);

    await expect(resolve(SAVE_BUTTON)).resolves.toStrictEqual(NOTHING);
  });
});

describe("files with the same content", () => {
  it("takes the one nearest the app", async () => {
    for (const path of ["a.tsx", "apps/web/src/z.tsx", "apps/docs/a.tsx"]) {
      repository.write(path, SAVE);
    }
    repository.commit();
    const app = join(repository.root, "apps/web");
    const { callSite } = await createStampResolver(app).resolve([SAVE_BUTTON]);

    expect(callSite?.path).toBe("apps/web/src/z.tsx");
  });
});

it("never takes the element around it for the element itself", async () => {
  repository.write("save.tsx", SAVE);
  repository.commit();

  const { around, callSite, component } = await resolve(null, SAVE_BUTTON);

  expect({ callSite, component }).toStrictEqual({
    callSite: null,
    component: null,
  });
  expect(around.map(({ line, path }) => `${path}:${line}`)).toStrictEqual([
    "save.tsx:4",
  ]);
});

describe("a stamp that names nothing here", () => {
  it.each([
    ["an unknown version", "0123456789ab.0"],
    ["an element the file does not have", SAVE_BUTTON.replace(/\..+$/u, ".zz")],
    ["an option for git", "--all"],
    ["a revision", "HEAD:save.tsx"],
  ])("gives nothing for %s", async (_case, stamp) => {
    repository.write("save.tsx", SAVE);
    repository.commit();

    await expect(resolve(stamp)).resolves.toStrictEqual(NOTHING);
  });

  it("keeps the places around it that it can find", async () => {
    repository.write("save.tsx", SAVE);
    repository.commit();

    const { around, callSite } = await resolve(
      "0123456789ab.0",
      "ba9876543210.1",
      SAVE_BUTTON
    );

    expect(callSite).toBeNull();
    expect(around.map(({ line, path }) => ({ line, path }))).toStrictEqual([
      { line: 4, path: "save.tsx" },
    ]);
  });

  it("never follows a link out of the repository", async () => {
    const outside = mkdtempSync(join(tmpdir(), "retouche-outside-"));
    writeFileSync(join(outside, "save.tsx"), SAVE);
    symlinkSync(join(outside, "save.tsx"), join(repository.root, "save.tsx"));

    await expect(resolve(SAVE_BUTTON)).resolves.toStrictEqual(NOTHING);

    rmSync(outside, { force: true, recursive: true });
  });

  it("says when the folder is in no repository", async () => {
    const folder = mkdtempSync(join(tmpdir(), "retouche-plain-"));
    writeFileSync(join(folder, "save.tsx"), SAVE);
    const resolver = createStampResolver(folder);

    expect(resolver.isRepository).toBeFalsy();
    await expect(resolver.resolve([SAVE_BUTTON])).resolves.toStrictEqual(
      NOTHING
    );

    rmSync(folder, { force: true, recursive: true });
  });
});
