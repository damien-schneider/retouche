// @vitest-environment node
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { describe, expect, it } from "vitest";

import { stampSource } from "../../../../stamp/stamp-source";
import { createRepository, stampOf } from "../../resolve/__tests__/git-fixture";
import { codeTable } from "../write-table";

const PRICE = `export function Price() {
  return (
    <section>
      <strong>12 €</strong>
    </section>
  );
}
`;

const PRICE_PLACE = {
  code: "<section>\n  <strong>12 €</strong>\n</section>",
  component: "Price",
  isCut: false,
  line: 3,
  path: "src/price.tsx",
};

/** Files in a folder that is in no Git repository. */
function looseFolder(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "retouche-code-"));
  for (const [path, code] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), code);
  }
  return root;
}

async function placesIn(root: string) {
  const { places } = await codeTable(root);
  return places;
}

describe("the files the table is made from", () => {
  it("cover the whole repository from an app inside it", async () => {
    const { root, write } = createRepository();
    write("apps/web/page.tsx", "export const Page = () => <main />;\n");
    write("packages/ui/src/price.tsx", PRICE);

    const places = await placesIn(join(root, "apps/web"));

    expect(places[stampOf(PRICE)]?.path).toBe("packages/ui/src/price.tsx");
  });

  it("leave out what Git ignores and installed packages", async () => {
    const { root, write } = createRepository();
    write(".gitignore", "generated\n");
    write("generated/price.tsx", PRICE);
    write("node_modules/ui/price.tsx", PRICE);

    await expect(placesIn(root)).resolves.toStrictEqual({});
  });

  it("need no Git repository", async () => {
    const root = looseFolder({
      ".cache/other.tsx": "export const Other = () => <aside />;\n",
      "node_modules/ui/index.jsx": "export const Ui = () => <nav />;\n",
      "src/price.tsx": PRICE,
    });

    const places = await placesIn(root);

    expect(Object.values(places).map(({ path }) => path)).toStrictEqual([
      "src/price.tsx",
      "src/price.tsx",
    ]);
  });

  it("are named by the one nearest the app when several have the same content", async () => {
    const { root, write } = createRepository();
    write("apps/admin/price.tsx", PRICE);
    write("apps/web/src/price.tsx", PRICE);

    const places = await placesIn(join(root, "apps/web"));

    expect(places[stampOf(PRICE)]?.path).toBe("apps/web/src/price.tsx");
  });
});

describe("the code of a library's component", () => {
  it("is found for a component of a package the build marks", async () => {
    const code = [
      'import { Button } from "@acme/kit";',
      'import { Price } from "./price";',
      "export const Buy = () => <Button><Price /></Button>;\n",
    ].join("\n");
    const { root, write } = createRepository();
    write("src/buy.tsx", code);
    const built = stampSource(code, "/build/buy.tsx", {
      components: ["@acme/kit"],
    });

    const places = await placesIn(root);

    expect(Object.values(places)).toStrictEqual([
      {
        code: "<Button><Price /></Button>",
        component: "Buy",
        isCut: false,
        line: 3,
        path: "src/buy.tsx",
      },
    ]);
    expect(built?.code).toContain(
      `<Button data-rt="${Object.keys(places)[0]}"`
    );
  });
});

describe("the code of an element", () => {
  it("is found by the stamp a build writes, with its place in the source", async () => {
    const { root, write } = createRepository();
    write("src/price.tsx", PRICE);

    await expect(placesIn(root)).resolves.toStrictEqual({
      [stampOf(PRICE)]: PRICE_PLACE,
      [stampOf(PRICE, 1)]: {
        ...PRICE_PLACE,
        code: "<strong>12 €</strong>",
        line: 4,
      },
    });
  });

  it("is the same for a file with Windows line endings", async () => {
    const { root, write } = createRepository();
    write("src/price.tsx", PRICE.replaceAll("\n", "\r\n"));

    const places = await placesIn(root);

    expect(places[stampOf(PRICE)]).toStrictEqual(PRICE_PLACE);
  });

  it("keeps the start of a long element, and says so", async () => {
    const items = Array.from({ length: 60 }, (_, item) => `  <i>${item}</i>`);
    const long = `const List = () => (\n<div>\n${items.join("\n")}\n</div>\n);\n`;
    const { root, write } = createRepository();
    write("list.tsx", long);

    const places = await placesIn(root);
    const list = places[stampOf(long)];

    expect(list?.isCut).toBeTruthy();
    expect(list?.code.split("\n")).toHaveLength(40);
  });
});
