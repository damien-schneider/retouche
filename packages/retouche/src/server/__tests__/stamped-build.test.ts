// @vitest-environment node
import {
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { build, type Plugin } from "vite";
import { afterAll, expect, it } from "vitest";
import { z } from "zod";

import { blobHash } from "../../stamp/blob-hash";
import { readStamp } from "../../stamp/stamp";
import { writtenElements } from "../../stamp/written-elements";
import { retoucheStamps } from "../adapters/vite";

const root = realpathSync(mkdtempSync(join(tmpdir(), "retouche-build-")));
// The built page finds React here.
symlinkSync(resolve("node_modules"), join(root, "node_modules"));

afterAll(() => {
  rmSync(root, { force: true, recursive: true });
});

const FILES = {
  "button.jsx": `import { cloneElement } from "react";

export function Button({ asChild, children, ...props }) {
  return asChild
    ? cloneElement(children, props)
    : <button {...props}>{children}</button>;
}

export function Inner({ element }) {
  return <span {...element.props} />;
}
`,
  "page.jsx": `import { Link } from "kit";
import { renderToStaticMarkup } from "react-dom/server";
import { Button, Inner } from "./button.jsx";

export const html = renderToStaticMarkup(
  <main>
    <Button type="submit">Save</Button>
    <Button asChild type="reset"><a href="/">Home</a></Button>
    <Inner element={<i title="mine" />} />
    <Link href="/library" />
  </main>
);
`,
};

/** A library from npm, which passes what it is given to its own tag. */
const KIT =
  'import { jsx } from "react/jsx-runtime";\nexport const Link = (props) => jsx("a", props);\n';

const TAG = /<(?<tag>\w+)[^>]*?data-rt="(?<stamp>[^"]+)"/gu;

/** Each rendered tag with the file and line its stamp names. */
function writtenAt(html: string): string[] {
  return [...html.matchAll(TAG)].map(({ groups }) => {
    const stamp = readStamp(groups?.stamp ?? "");
    const [name = "", code = ""] =
      Object.entries(FILES).find(([, source]) =>
        blobHash(source).startsWith(stamp?.blob ?? "none")
      ) ?? [];
    const element = writtenElements(code, name)?.[stamp?.index ?? -1];
    return `${groups?.tag} ${name}:${element?.line}`;
  });
}

// Listed first and rewriting every file, as a router's or a compiler's plugin does.
const banner: Plugin = {
  enforce: "pre",
  name: "banner",
  transform: (code) => `/* banner */\n${code}`,
};

async function builtPage(): Promise<string> {
  for (const [name, code] of Object.entries(FILES)) {
    writeFileSync(join(root, name), code);
  }
  writeFileSync(join(root, "kit.js"), KIT);
  await build({
    build: {
      outDir: "dist",
      rolldownOptions: { output: { entryFileNames: "page.mjs" } },
      ssr: "page.jsx",
    },
    configFile: false,
    logLevel: "silent",
    plugins: [banner, retoucheStamps({ components: ["kit"] })],
    resolve: { alias: { kit: join(root, "kit.js") } },
    root,
  });
  const url = pathToFileURL(join(root, "dist/page.mjs"));
  const page: unknown = await import(url.href);
  return z.object({ html: z.string() }).parse(page).html;
}

it("names the most useful place for each element of a Vite build", async () => {
  // A shared component's own tag, but the caller's when the caller wrote the element itself or a
  // library drew it.
  expect(writtenAt(await builtPage())).toStrictEqual([
    "main page.jsx:6",
    "button button.jsx:6",
    "a page.jsx:8",
    "span page.jsx:9",
    "a page.jsx:10",
  ]);
});
