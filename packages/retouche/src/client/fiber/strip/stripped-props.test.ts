import { describe, expect, it } from "vitest";

import { compileConfig, findOverrides } from "../../../rules/find-overrides";
import type { CallProps } from "../../../rules/props/prop-readings";
import { swapProps } from "./stripped-props";

const config = compileConfig({
  components: ["Text"],
  props: { "_*": "condition", fz: "font-size", sx: "style" },
});

function overridesOf(props: CallProps) {
  return findOverrides(config, { component: "Text", props });
}

function sxOfTheme() {
  return { color: "red" };
}

describe("the props a call site renders with, without its overrides", () => {
  it("takes away only the overriding classes and inline styles", () => {
    const props = {
      className: "mt-4 text-lg",
      style: { fontSize: 18, width: "100%" },
    };

    expect(swapProps(props, overridesOf(props))).toStrictEqual({
      original: props,
      stripped: { className: "mt-4", style: { width: "100%" } },
    });
  });

  it("unsets a prop, and gives its value back to restore", () => {
    const props = { fz: "lg", title: "Pricing" };

    expect(swapProps(props, overridesOf(props))).toStrictEqual({
      original: { fz: "lg" },
      stripped: { fz: undefined },
    });
  });

  it("takes keys out of a style object, under selectors and in arrays, and keeps the rest", () => {
    const sx = [
      { fontSize: 12, mt: 1 },
      { "&:hover": { bgcolor: "gray", color: "red" } },
    ];
    const asWritten = structuredClone(sx);

    const { original, stripped } = swapProps({ sx }, overridesOf({ sx }));

    expect(stripped).toStrictEqual({
      sx: [{ mt: 1 }, { "&:hover": { bgcolor: "gray" } }],
    });
    expect(original.sx).toBe(sx);
    expect(sx).toStrictEqual(asWritten);
  });

  it("takes keys out of a style array and a prop named after a condition", () => {
    const props = {
      _hover: { bg: "gray", color: "red" },
      style: [{ fontSize: 12, width: 1 }, false],
    };

    expect(swapProps(props, overridesOf(props)).stripped).toStrictEqual({
      _hover: { bg: "gray" },
      style: [{ width: 1 }, false],
    });
  });

  it("leaves a style object alone once the key is no longer where it was", () => {
    const overrides = overridesOf({ sx: { "&:hover": { color: "red" } } });

    expect(swapProps({ sx: sxOfTheme }, overrides).stripped.sx).toBe(sxOfTheme);
  });
});
