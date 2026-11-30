import { describe, expect, it } from "vitest";

import {
  chakraProps,
  defineConfig,
  mantineProps,
  muiProps,
  type PropReading,
  retoucheConfigSchema,
} from "../define-config";
import { compileConfig, findOverrides } from "../find-overrides";
import type { CallProps } from "../props/prop-readings";

function labelsWith(
  props: Record<string, PropReading>,
  callProps: CallProps
): string[] {
  const config = compileConfig(
    defineConfig({ components: ["Text"], props: { ...props } })
  );
  return findOverrides(config, { component: "Text", props: callProps }).map(
    ({ label }) => label
  );
}

describe("the props presets for component libraries", () => {
  it("are each a valid config", () => {
    for (const props of [mantineProps, chakraProps, muiProps]) {
      expect(
        retoucheConfigSchema.safeParse({ components: ["Text"], props }).error
      ).toBeUndefined();
    }
  });

  it("can be extended with the app's own props", () => {
    expect(
      labelsWith(
        { ...mantineProps, textStyle: "font-size" },
        {
          fz: "lg",
          textStyle: "caption",
        }
      )
    ).toStrictEqual(['fz="lg"', 'textStyle="caption"']);
  });
});

describe("Mantine", () => {
  it("reports the style props that set type", () => {
    expect(
      labelsWith(mantineProps, {
        c: "dimmed",
        ff: "monospace",
        fs: "italic",
        fw: 700,
        fz: "lg",
        lh: "xs",
        lts: 1,
        td: "underline",
        tt: "uppercase",
      })
    ).toHaveLength(9);
  });

  it("leaves the props that pick a variant or set layout", () => {
    expect(
      labelsWith(mantineProps, {
        color: "red",
        mt: "md",
        size: "lg",
        ta: "center",
        variant: "light",
      })
    ).toStrictEqual([]);
  });
});

describe("Chakra UI", () => {
  it("reports the style props that set type, text styles included", () => {
    expect(
      labelsWith(chakraProps, {
        color: "fg.muted",
        fontSize: "lg",
        fontWeight: "semibold",
        textStyle: "sm",
      })
    ).toStrictEqual([
      'color="fg.muted"',
      'fontSize="lg"',
      'fontWeight="semibold"',
      'textStyle="sm"',
    ]);
  });

  it("reads the css prop as a style object, conditions and text styles included", () => {
    expect(
      labelsWith(chakraProps, {
        css: {
          _hover: { textDecoration: "underline" },
          fontSize: "sm",
          textStyle: "xs",
        },
      })
    ).toStrictEqual([
      "_hover { textDecoration: underline }",
      "fontSize: sm",
      "textStyle: xs",
    ]);
  });

  it("leaves the props that pick a variant or set layout", () => {
    expect(
      labelsWith(chakraProps, {
        colorPalette: "red",
        mt: 4,
        size: "sm",
        textAlign: "center",
        variant: "outline",
      })
    ).toStrictEqual([]);
  });
});

describe("Chakra UI condition props", () => {
  it("reads condition props, its own and the theme's, under their condition", () => {
    expect(
      labelsWith(chakraProps, {
        _groupHover: { color: "fg" },
        _hover: { bg: "gray.100", textDecor: "underline" },
        _supportsHover: { fontWeight: "bold" },
      })
    ).toStrictEqual([
      "_groupHover { color: fg }",
      "_hover { textDecor: underline }",
      "_supportsHover { fontWeight: bold }",
    ]);
  });
});

describe("Material UI", () => {
  it("reports type set through sx, typography variants included", () => {
    expect(
      labelsWith(muiProps, {
        sx: { color: "text.secondary", fontWeight: 700, typography: "body2" },
      })
    ).toStrictEqual([
      "color: text.secondary",
      "fontWeight: 700",
      "typography: body2",
    ]);
  });

  it("reports the system props Box and Typography take through v7", () => {
    expect(
      labelsWith(muiProps, {
        fontFamily: "monospace",
        fontStyle: "italic",
        fontWeight: "bold",
        letterSpacing: 2,
        lineHeight: 1.2,
        textTransform: "none",
        typography: "caption",
      })
    ).toHaveLength(7);
  });

  it("leaves the props components own, such as an icon's size or a palette color", () => {
    expect(
      labelsWith(muiProps, {
        color: "secondary",
        fontSize: "small",
        variant: "body2",
      })
    ).toStrictEqual([]);
  });
});
