// @vitest-environment node
import { execFileSync } from "node:child_process";
import { SourceMap, type SourceMapPayload } from "node:module";

import { describe, expect, it } from "vitest";
import { z } from "zod";

import { readStamp } from "./stamp";
import { stampSource } from "./stamp-source";
import { writtenElements } from "./written-elements";

const ATTRIBUTE = / data-rt="[0-9a-f]{12}\.(?<index>[0-9a-z]+)"/gu;

/** The code with every stamp cut down to its index, or null when nothing was stamped. */
function stamped(
  code: string,
  fileName = "/app/page.tsx",
  packages: string[] = []
): string | null {
  const output =
    stampSource(code, fileName, { components: packages })?.code ?? null;
  return output === null ? null : output.replaceAll(ATTRIBUTE, " #$<index>");
}

function firstStamp(code: string, fileName = "/app/page.tsx") {
  const [stamp] = stampSource(code, fileName)?.code.match(ATTRIBUTE) ?? [];
  return readStamp(stamp?.slice(' data-rt="'.length, -1) ?? "");
}

function components(code: string): (string | null)[] | undefined {
  return writtenElements(code, "/app/page.tsx")?.map(
    ({ component }) => component
  );
}

describe("where a stamp goes", () => {
  it.each([
    ["a plain tag", "x = <p>a</p>", "x = <p #0>a</p>"],
    ["a self-closing tag", "x = <br/>", "x = <br #0/>"],
    ["before a spread", "x = <p {...props} />", "x = <p #0 {...props} />"],
    [
      "before a comment",
      "x = <p /* why */ id='a' // > \n/>",
      "x = <p #0 /* why */ id='a' // > \n/>",
    ],
    [
      "after type arguments",
      "x = <my-list<Row<string>> rows={rows} />",
      "x = <my-list<Row<string>> #0 rows={rows} />",
    ],
    [
      "elements inside attributes",
      "x = <p a={<b />}><i /></p>",
      "x = <p #0 a={<b #1 />}><i #2 /></p>",
    ],
    [
      "conditional and mapped elements",
      "x = ok ? <p /> : rows.map((r) => <li key={r}>{r && <b />}</li>)",
      "x = ok ? <p #0 /> : rows.map((r) => <li #1 key={r}>{r && <b #2 />}</li>)",
    ],
  ])("handles %s", (_case, code, expected) => {
    expect(stamped(code)).toBe(expected);
  });

  it("leaves alone what only looks like a tag", () => {
    const lookalikes = [
      "const id = <T,>(value: T) => value;",
      "const less = a <b && c> d;",
      "const pattern = /<div>/u;",
      ["const text = `<div>$", "{'<p>'}</div>`;"].join(""),
      "// <div>",
      "const list = new Map<string, div>();",
    ].join("\n");

    expect(stamped(lookalikes)).toBeNull();
    expect(stamped(`${lookalikes}\nx = <p />`)).toBe(
      `${lookalikes}\nx = <p #0 />`
    );
  });
});

describe("which elements are stamped", () => {
  it("skips components, fragments, members and namespaced tags", () => {
    const code = "x = <><Card /><ui.button /><svg:rect /><p /></>";

    expect(stamped(code)).toBe(
      "x = <><Card /><ui.button /><svg:rect /><p #0 /></>"
    );
  });

  it("keeps a stamp the code already has, and still counts the element", () => {
    expect(stamped('x = <p data-rt="mine"><b /></p>')).toBe(
      'x = <p data-rt="mine"><b #1 /></p>'
    );
  });

  it("counts but never touches the tags of another renderer", () => {
    expect(stamped("x = <group><mesh /><p /></group>")).toBe(
      "x = <group><mesh /><p #2 /></group>"
    );
  });
});

function withKit(code: string): string | null {
  return stamped(code, "/app/page.tsx", ["@acme/kit"]);
}

describe("the components of a package the app names", () => {
  it("are stamped however they are imported", () => {
    const imports = [
      'import Kit, { Button as Action } from "@acme/kit";',
      'import * as Menu from "@acme/kit/menu";',
    ].join("\n");

    expect(
      withKit(
        `${imports}\nx = <><Kit /><Action<Row> {...props} /><Menu.Item /></>`
      )
    ).toBe(
      `${imports}\nx = <><Kit #0 /><Action<Row> #1 {...props} /><Menu.Item #2 /></>`
    );
  });

  it("leave every other component alone", () => {
    const code = [
      'import { Mesh } from "@acme/kitchen";',
      'import { Card } from "./card";',
      "x = <><Mesh /><Card /><Local /></>",
    ].join("\n");

    expect(withKit(code)).toBeNull();
  });

  it("never move the stamps of the plain tags", () => {
    const code =
      'import { Button } from "@acme/kit";\nx = <p><Button /><b /></p>';

    expect(stamped(code)).toBe(
      'import { Button } from "@acme/kit";\nx = <p #0><Button /><b #1 /></p>'
    );
    expect(withKit(code)).toBe(
      'import { Button } from "@acme/kit";\nx = <p #0><Button #2 /><b #1 /></p>'
    );
  });
});

describe("which files are stamped", () => {
  it("leaves a file that does not parse to the bundler", () => {
    expect(stamped("x = <p><b></p>")).toBeNull();
  });

  it("never stamps an installed package", () => {
    const code = "x = <p />";

    expect(stamped(code, "/app/node_modules/ui/card.jsx")).toBeNull();
    expect(
      stamped(code, String.raw`C:\app\node_modules\ui\card.jsx`)
    ).toBeNull();
    expect(stamped(code, "/app/card.jsx")).toBe("x = <p #0 />");
  });

  it("reads Flow types, decorators and a name declared twice", () => {
    expect(
      stamped("type A = {| a: 1 |}; const f = (a: A): X => <p />;", "/a.js")
    ).toBe("type A = {| a: 1 |}; const f = (a: A): X => <p #0 />;");
    expect(stamped("@observer class A { r() { return <p /> } }")).toBe(
      "@observer class A { r() { return <p #0 /> } }"
    );
    expect(stamped("let a; let a; x = <p />")).toBe(
      "let a; let a; x = <p #0 />"
    );
  });
});

describe("the version a stamp names", () => {
  const code =
    'export const Page = () => (\n  <p title="é">\n    a\n  </p>\n);\n';

  it("is the hash Git gives the file, whatever its line breaks", () => {
    const hash = execFileSync("git", ["hash-object", "--stdin"], {
      encoding: "utf-8",
      input: code,
    });
    const blob = hash.slice(0, 12);

    expect(firstStamp(code)).toStrictEqual({ blob, index: 0 });
    expect(firstStamp(code.replaceAll("\n", "\r\n"))).toStrictEqual({
      blob,
      index: 0,
    });
  });

  it("keeps Windows line breaks in the code", () => {
    expect(stamped("x = (\r\n  <p />\r\n);\r\n")).toBe(
      "x = (\r\n  <p #0 />\r\n);\r\n"
    );
  });
});

it("maps the code after a stamp back to where it was written", () => {
  const code =
    "const x = 1;\nexport const Page = () => <p onClick={save} />;\n";
  const output = stampSource(code, "/app/page.tsx");
  const lines = output?.code.split("\n") ?? [];
  const payload = z
    .custom<SourceMapPayload>()
    .parse(JSON.parse(String(output?.map)));
  const map = new SourceMap(payload);

  expect(map.findEntry(1, lines[1]?.indexOf("save") ?? 0)).toMatchObject({
    originalColumn: code.split("\n")[1]?.indexOf("save"),
    originalLine: 1,
    originalSource: "/app/page.tsx",
  });
});

describe("the component an element belongs to", () => {
  it.each([
    ["a function", "function Card() { return <p /> }", "Card"],
    ["a variable", "const Card = () => <p />", "Card"],
    ["a typed variable", "const Card = (() => <p />) satisfies FC", "Card"],
    [
      "memo and forwardRef",
      "const Card = memo(React.forwardRef((p, r) => <p />))",
      "Card",
    ],
    [
      "a default export",
      "export default function Card() { return <p /> }",
      "Card",
    ],
    ["a class", "class Card extends C { render() { return <p /> } }", "Card"],
    [
      "a callback inside it",
      "function Card() { const row = () => <p />; return rows.map(row) }",
      "Card",
    ],
    ["another function's result", "const Card = build(() => <p />)", null],
    ["a lowercase function", "function renderCard() { return <p /> }", null],
    ["an anonymous default export", "export default () => <p />", null],
  ])("reads %s", (_case, code, component) => {
    expect(components(code)).toStrictEqual([component]);
  });
});
