import { describe, expect, it } from "vitest";

import { compileConfig, findOverrides } from "../find-overrides";
import type { CallProps } from "../props/prop-readings";

const withProps = compileConfig({
  allow: [{ component: "Button", properties: ["font-weight"] }],
  components: ["Button", "Text"],
  props: {
    "_*": "condition",
    css: "style",
    fw: "font-weight",
    fz: "font-size",
    sx: "style",
    textStyle: ["font-size", "line-height"],
  },
});

function propsFound(component: string, props: CallProps) {
  return findOverrides(withProps, { component, props }).map(
    ({ groups, label }) => [label, groups]
  );
}

describe("typography set through props the config names", () => {
  it("reports each prop by the properties it is mapped to", () => {
    expect(
      propsFound("Text", { fw: 700, fz: "sm", textStyle: "caption" })
    ).toStrictEqual([
      ["fw={700}", ["font-weight"]],
      ['fz="sm"', ["font-size"]],
      ['textStyle="caption"', ["font-size", "line-height"]],
    ]);
  });

  it("names the prop to take away when previewing without it", () => {
    expect(
      findOverrides(withProps, { component: "Text", props: { fz: "sm" } })
    ).toMatchObject([{ target: { kind: "prop", prop: "fz" } }]);
  });

  it("ignores a prop left unset", () => {
    expect(
      propsFound("Text", { fw: null, fz: undefined, textStyle: "" })
    ).toStrictEqual([]);
    expect(propsFound("Text", { fw: false, textStyle: " " })).toStrictEqual([]);
  });

  it("ignores props the config does not name", () => {
    expect(
      propsFound("Text", { fontSize: "lg", size: "sm", weight: "bold" })
    ).toStrictEqual([]);
  });

  it("lets an allowed property through, whichever prop sets it", () => {
    expect(
      propsFound("Button", { fw: 700, sx: { fontWeight: 600 } })
    ).toStrictEqual([]);
    expect(propsFound("Text", { fw: 700 })).toStrictEqual([
      ["fw={700}", ["font-weight"]],
    ]);
  });
});

describe("how a prop's value is shown", () => {
  it("shows a responsive value as written", () => {
    expect(
      propsFound("Text", { fw: [400, null, 700], fz: { base: "sm", md: "lg" } })
    ).toStrictEqual([
      ["fw={[400, null, 700]}", ["font-weight"]],
      ['fz={{ base: "sm", md: "lg" }}', ["font-size"]],
    ]);
  });

  it("shortens a value too rich to show", () => {
    expect(
      propsFound("Text", { fw: () => 700, fz: { base: { sm: "lg" } } })
    ).toStrictEqual([
      ["fw={…}", ["font-weight"]],
      ["fz={…}", ["font-size"]],
    ]);
  });
});

describe("a style object passed through another prop, such as sx", () => {
  it("reads its keys like an inline style, values the library resolves included", () => {
    expect(
      propsFound("Text", {
        sx: {
          color: "primary.main",
          fontSize: { md: 14, xs: 12 },
          fontWeight: () => 600,
          mt: 2,
        },
      })
    ).toStrictEqual([
      ["color: primary.main", ["text-color"]],
      ["fontSize: { md: 14, xs: 12 }", ["font-size"]],
      ["fontWeight: …", ["font-weight"]],
    ]);
  });

  it("reads a key named after a prop the config maps, such as a text style", () => {
    expect(
      propsFound("Text", {
        sx: { "&:hover": { fz: 12 }, textStyle: "caption" },
      })
    ).toStrictEqual([
      ["&:hover { fz: 12 }", ["font-size"]],
      ["textStyle: caption", ["font-size", "line-height"]],
    ]);
  });

  it("reads a key named after a prop a pattern maps", () => {
    const patterned = compileConfig({
      components: ["Text"],
      props: { sx: "style", "type*": ["font-size", "line-height"] },
    });
    expect(
      findOverrides(patterned, {
        component: "Text",
        props: { sx: { typeScale: "caption" } },
      }).map(({ groups, label }) => [label, groups])
    ).toStrictEqual([["typeScale: caption", ["font-size", "line-height"]]]);
  });
});

describe("type a style object sets under a selector or a media query", () => {
  it("reads it where it is set", () => {
    const found = findOverrides(withProps, {
      component: "Text",
      props: {
        sx: {
          "&:hover": { bgcolor: "red", color: "red" },
          "@media (min-width: 600px)": { "& b": { fontSize: 18 } },
        },
      },
    });
    expect(found).toStrictEqual([
      {
        groups: ["text-color"],
        label: "&:hover { color: red }",
        target: {
          kind: "style",
          prop: "sx",
          property: "color",
          scope: "&:hover",
          within: ["&:hover"],
        },
      },
      {
        groups: ["font-size"],
        label: "@media (min-width: 600px) & b { fontSize: 18 }",
        target: {
          kind: "style",
          prop: "sx",
          property: "fontSize",
          scope: "@media (min-width: 600px) & b",
          within: ["@media (min-width: 600px)", "& b"],
        },
      },
    ]);
  });
});

describe("a style object passed through a prop named after a condition, such as _hover", () => {
  it("reads it under that condition", () => {
    const found = findOverrides(withProps, {
      component: "Text",
      props: { _hover: { _dark: { color: "red" }, fontWeight: 600 } },
    });
    expect(found.map(({ label, target }) => [label, target])).toStrictEqual([
      [
        "_hover _dark { color: red }",
        {
          kind: "style",
          prop: "_hover",
          property: "color",
          scope: "_hover _dark",
          within: ["_dark"],
        },
      ],
      [
        "_hover { fontWeight: 600 }",
        {
          kind: "style",
          prop: "_hover",
          property: "fontWeight",
          scope: "_hover",
          within: [],
        },
      ],
    ]);
  });
});

describe("props matched by a pattern", () => {
  it("reads every prop the pattern matches, but never className or style twice", () => {
    const config = compileConfig({
      components: ["Text"],
      props: { "*": "style", "_*": "condition", fz: "font-size" },
    });
    expect(
      findOverrides(config, {
        component: "Text",
        props: {
          _focus: { color: "red" },
          className: "text-lg",
          fz: "sm",
          style: { fontSize: 12 },
          title: "Pricing",
          typo: { lineHeight: 1 },
        },
      }).map(({ label }) => label)
    ).toStrictEqual([
      "text-lg",
      "fontSize: 12",
      "_focus { color: red }",
      'fz="sm"',
      "lineHeight: 1",
    ]);
  });
});

describe("a style object written as an array, a function or a loop", () => {
  it("reads each style of an array and skips the ones switched off", () => {
    const found = findOverrides(withProps, {
      component: "Text",
      props: {
        sx: [{ fontSize: 12 }, false, null, { mt: 1 }, { color: "red" }],
      },
    });
    expect(found).toMatchObject([
      { label: "fontSize: 12", target: { prop: "sx", within: [0] } },
      { label: "color: red", target: { prop: "sx", within: [4] } },
    ]);
  });

  it("reads nothing from a function, which needs the library's theme", () => {
    expect(propsFound("Text", { sx: () => ({ fontSize: 12 }) })).toStrictEqual(
      []
    );
  });

  it("reads a style object that contains itself once", () => {
    const sx = { "&:hover": {}, fontSize: 12 };
    sx["&:hover"] = sx;
    expect(propsFound("Text", { sx })).toStrictEqual([
      ["fontSize: 12", ["font-size"]],
    ]);
  });

  it("reads every prop mapped to a style object", () => {
    expect(
      propsFound("Text", { css: { lineHeight: 1.2 }, sx: { fontSize: 12 } })
    ).toStrictEqual([
      ["lineHeight: 1.2", ["line-height"]],
      ["fontSize: 12", ["font-size"]],
    ]);
  });
});
