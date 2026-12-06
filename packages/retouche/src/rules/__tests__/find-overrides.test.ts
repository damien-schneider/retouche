import { describe, expect, it } from "vitest";

import type { WatchedGroup } from "../class-groups";
import type { RetoucheConfig } from "../define-config";
import {
  compileConfig,
  findOverrides,
  type SheetGroups,
} from "../find-overrides";
import type { CallProps } from "../props/prop-readings";

function sheetOf(classes: [string, WatchedGroup[]][]): SheetGroups {
  return { classes: new Map(classes), customProperties: new Map() };
}

const config: RetoucheConfig = {
  allow: [
    { classes: ["text-muted-*"] },
    { classes: ["uppercase"], component: "Text" },
    { component: "Button", properties: ["font-weight"] },
  ],
  components: ["Button", "Text"],
};

const compiled = compileConfig(config);

function labelsFound(
  component: string,
  props: CallProps,
  sheetGroups?: SheetGroups
) {
  return findOverrides(compiled, { component, props }, sheetGroups).map(
    ({ groups, label }) => [label, groups]
  );
}

describe("finding call-site overrides", () => {
  it("reports a font size passed to a watched component", () => {
    expect(
      findOverrides(compiled, {
        component: "Button",
        props: { className: "mt-4 text-lg" },
      })
    ).toStrictEqual([
      {
        groups: ["font-size"],
        label: "text-lg",
        target: { kind: "class", token: "text-lg" },
      },
    ]);
  });

  it("leaves layout and paint outside the text alone", () => {
    expect(
      labelsFound("Button", {
        className: "flex w-full gap-2 mt-4 bg-red-500 rounded-md",
      })
    ).toStrictEqual([]);
  });

  it("leaves truncation, wrapping and scrolling utilities alone", () => {
    expect(
      labelsFound("Text", {
        className:
          "truncate line-clamp-2 text-ellipsis text-clip whitespace-nowrap text-nowrap break-words overflow-x-auto scroll-mt-4 snap-start",
      })
    ).toStrictEqual([]);
  });

  it("reads variants and important marks before classifying", () => {
    expect(
      labelsFound("Text", { className: "md:!text-xl hover:text-red-500" })
    ).toStrictEqual([
      ["md:!text-xl", ["font-size"]],
      ["hover:text-red-500", ["text-color"]],
    ]);
  });

  it("leaves the tint of icons inside the component alone", () => {
    const found = labelsFound("Text", {
      className:
        "[&_svg]:text-muted-foreground [&>svg:not(.size)]:text-lg [&>textarea]:text-lg [&:has(svg)]:font-medium",
    });
    expect(found.map(([label]) => label)).toStrictEqual([
      "[&>textarea]:text-lg",
      "[&:has(svg)]:font-medium",
    ]);
  });
});

describe("the app's own type scale, read from its stylesheets", () => {
  const sheetGroups = sheetOf([
    ["text-caption", ["font-size"]],
    ["text-brand", ["text-color"]],
    ["font-book", ["font-weight"]],
    ["text-uppercase", ["text-transform"]],
    ["text-truncate", []],
  ]);

  function groupsFound(className: string) {
    return labelsFound("Text", { className }, sheetGroups);
  }

  it("tells a custom size from a custom color by what the stylesheet sets", () => {
    expect(groupsFound("text-caption text-brand")).toStrictEqual([
      ["text-caption", ["font-size"]],
      ["text-brand", ["text-color"]],
    ]);
  });

  it("reads a custom size behind a variant", () => {
    expect(groupsFound("md:text-caption")).toStrictEqual([
      ["md:text-caption", ["font-size"]],
    ]);
  });

  it("tells a custom weight from a font family", () => {
    expect(groupsFound("font-book font-display")).toStrictEqual([
      ["font-book", ["font-weight"]],
      ["font-display", ["font-family"]],
    ]);
  });

  it("reads text classes that are neither a size nor a color", () => {
    expect(groupsFound("text-uppercase text-truncate")).toStrictEqual([
      ["text-uppercase", ["text-transform"]],
    ]);
  });
});

describe("overrides the team has allowed", () => {
  it("lets an allowed class through on every component", () => {
    expect(
      labelsFound("Button", { className: "text-muted-foreground" })
    ).toStrictEqual([]);
  });

  it("lets a class through only on the component it is allowed on", () => {
    expect(labelsFound("Text", { className: "md:uppercase" })).toStrictEqual(
      []
    );
    expect(labelsFound("Button", { className: "uppercase" })).toStrictEqual([
      ["uppercase", ["text-transform"]],
    ]);
  });

  it("lets every override of an allowed property through, class or style", () => {
    expect(
      labelsFound("Button", {
        className: "font-bold",
        style: { fontWeight: 600 },
      })
    ).toStrictEqual([]);
    expect(labelsFound("Text", { className: "font-bold" })).toStrictEqual([
      ["font-bold", ["font-weight"]],
    ]);
  });
});

describe("how an allow entry matches an override", () => {
  it("matches an allowed class by its name, whatever variants or important mark it carries", () => {
    expect(
      labelsFound("Button", {
        className: "md:hover:!text-muted-foreground dark:text-muted-ink/80",
      })
    ).toStrictEqual([]);
  });

  it("lets an override through when it matches either list of an entry", () => {
    const mixed = compileConfig({
      allow: [
        {
          classes: ["tracking-*"],
          component: "Heading",
          properties: ["font-size"],
        },
      ],
      components: ["Heading"],
    });
    expect(
      findOverrides(mixed, {
        component: "Heading",
        props: {
          className: "tracking-wide text-lg font-bold",
          style: { fontSize: 18 },
        },
      }).map(({ label }) => label)
    ).toStrictEqual(["font-bold"]);
  });
});

describe("classes styled by the page's own stylesheets", () => {
  it("reads the type a stylesheet gives a class Tailwind does not know", () => {
    const sheetGroups = sheetOf([
      ["eyebrow", ["text-transform", "letter-spacing"]],
    ]);
    expect(
      findOverrides(
        compiled,
        { component: "Button", props: { className: "card eyebrow" } },
        sheetGroups
      )
    ).toStrictEqual([
      {
        groups: ["text-transform", "letter-spacing"],
        label: "eyebrow",
        target: { kind: "class", token: "eyebrow" },
      },
    ]);
  });
});

describe("design system knobs: custom properties its stylesheets read", () => {
  const knobs: SheetGroups = {
    classes: new Map(),
    customProperties: new Map<string, WatchedGroup[]>([
      ["--button-font-size", ["font-size"]],
      ["--button-foreground", ["text-color"]],
    ]),
  };

  it("reports a knob set in an inline style, and none that only lays out", () => {
    expect(
      labelsFound(
        "Button",
        { style: { "--button-foreground": "red", "--sidebar-width": "2rem" } },
        knobs
      )
    ).toStrictEqual([["--button-foreground: red", ["text-color"]]]);
  });

  it("reports a knob set by an arbitrary property class", () => {
    expect(
      labelsFound(
        "Button",
        { className: "[--button-font-size:14px] [--button-gap:4px]" },
        knobs
      )
    ).toStrictEqual([["[--button-font-size:14px]", ["font-size"]]]);
  });
});

describe("Tailwind builds with a prefix", () => {
  it("reads a v4 prefix as a variant and a v3 prefix through the stylesheet", () => {
    expect(
      labelsFound(
        "Text",
        { className: "tw:text-lg tw:flex tw-font-bold tw-mt-4" },
        sheetOf([
          ["tw-font-bold", ["font-weight"]],
          ["tw-mt-4", []],
        ])
      )
    ).toStrictEqual([
      ["tw:text-lg", ["font-size"]],
      ["tw-font-bold", ["font-weight"]],
    ]);
  });
});

describe("props that are not a class string", () => {
  it("catches inline style overrides too", () => {
    expect(
      findOverrides(compiled, {
        component: "Text",
        props: { style: { fontSize: 18, width: "100%" } },
      })
    ).toStrictEqual([
      {
        groups: ["font-size"],
        label: "fontSize: 18",
        target: {
          kind: "style",
          prop: "style",
          property: "fontSize",
          scope: "",
          within: [],
        },
      },
    ]);
  });

  it("ignores className values that are not strings", () => {
    expect(labelsFound("Button", { className: () => "text-lg" })).toStrictEqual(
      []
    );
  });
});

describe("what an inline style sets", () => {
  it("ignores style values React never applies", () => {
    expect(
      labelsFound("Text", {
        style: {
          "&:hover": { color: "red" },
          color: undefined,
          fontSize: null,
          fontWeight: false,
          letterSpacing: "",
          lineHeight: { md: 1.5 },
        },
      })
    ).toStrictEqual([]);
  });

  it("reads every way a style object can set type", () => {
    const found = labelsFound("Text", {
      style: {
        "font-size": 18,
        font: "600 14px/20px Inter",
        textDecorationThickness: 2,
        WebkitTextFillColor: "transparent",
      },
    });
    expect(found.map(([, groups]) => groups)).toStrictEqual([
      ["font-size"],
      ["font-style", "font-weight", "font-size", "line-height", "font-family"],
      ["text-decoration"],
      ["text-color"],
    ]);
  });
});

describe("an inline style written as an array", () => {
  it("reads each style of it, as Mantine takes", () => {
    expect(
      findOverrides(compiled, {
        component: "Text",
        props: {
          style: [
            { fontSize: 12 },
            false,
            () => ({ color: "red" }),
            [{ color: "red" }],
          ],
        },
      }).map(({ label, target }) => [label, target])
    ).toStrictEqual([
      [
        "fontSize: 12",
        {
          kind: "style",
          prop: "style",
          property: "fontSize",
          scope: "",
          within: [0],
        },
      ],
      [
        "color: red",
        {
          kind: "style",
          prop: "style",
          property: "color",
          scope: "",
          within: [3, 0],
        },
      ],
    ]);
  });
});
