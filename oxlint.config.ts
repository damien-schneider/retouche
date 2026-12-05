import { defineConfig } from "oxlint";
import antiSlop from "ultracite/oxlint/anti-slop";
import core from "ultracite/oxlint/core";
import react from "ultracite/oxlint/react";
import tanstack from "ultracite/oxlint/tanstack";
import vitest from "ultracite/oxlint/vitest";

const HOVER_THROUGH_TARGET =
  "React skips it when the pointer comes from another React tree: use shell/hover-target.ts.";

const REACT_19_IMPORTS = {
  importNames: ["forwardRef", "memo", "useCallback", "useMemo"],
  message: "React 19: pass ref as a prop and compute inline; no memoization.",
  name: "react",
};

const BROWSER_ONLY =
  "The overlay runs in the browser: share it through a pure module.";
const SERVER_ONLY =
  "The dev route runs in Node: share it through a pure module.";
const SHARED =
  "Pure code runs in the overlay and the dev route alike: take it as a parameter.";

const SRC = "packages/retouche/src";
const PURE_FILES = [
  `${SRC}/{host,rules,source,voice}/**`,
  `${SRC}/{clock,element-markdown,hand-arrow,protocol,theme}.ts`,
];
const TEST_FILES = ["**/*.test.ts", "**/*.test.tsx"];
const FIXTURE_FILES = [...TEST_FILES, "**/testing/**", "**/__tests__/**"];

const PACKAGE_MOTION = {
  group: ["motion", "motion/*", "framer-motion"],
  message: "Only the site uses Motion: the overlay animates with CSS.",
};

function restrictedImports(
  patterns: { group: string[]; message: string }[]
): ["error", object] {
  return [
    "error",
    { paths: [REACT_19_IMPORTS], patterns: [PACKAGE_MOTION, ...patterns] },
  ];
}

const NODE_IMPORTS = ["node:*"];
const SERVER_IMPORTS = ["**/server/**"];
const CLIENT_IMPORTS = ["**/client/**"];
const RUNTIME_GLOBALS = [
  "document",
  "localStorage",
  "location",
  "navigator",
  "process",
  "sessionStorage",
  "window",
];

export default defineConfig({
  extends: [core, react, tanstack, antiSlop],
  ignorePatterns: ["**/routeTree.gen.ts"],
  options: { typeAware: true },
  overrides: [
    {
      files: ["packages/retouche/**"],
      rules: { "no-restricted-imports": restrictedImports([]) },
    },
    {
      files: [`${SRC}/client/**`],
      rules: {
        "no-restricted-imports": restrictedImports([
          { group: [...NODE_IMPORTS, ...SERVER_IMPORTS], message: SERVER_ONLY },
        ]),
      },
    },
    {
      files: [`${SRC}/server/**`],
      rules: {
        "no-restricted-imports": restrictedImports([
          { group: CLIENT_IMPORTS, message: BROWSER_ONLY },
        ]),
      },
    },
    {
      files: PURE_FILES,
      rules: {
        "no-restricted-globals": [
          "error",
          ...RUNTIME_GLOBALS.map((name) => ({ message: SHARED, name })),
        ],
        "no-restricted-imports": restrictedImports([
          {
            group: [...NODE_IMPORTS, ...SERVER_IMPORTS, ...CLIENT_IMPORTS],
            message: SHARED,
          },
        ]),
      },
    },
    {
      files: FIXTURE_FILES,
      rules: {
        "no-restricted-globals": "off",
        "no-restricted-imports": restrictedImports([]),
      },
    },
    {
      files: ["**/*.tsx"],
      rules: { "typescript/explicit-module-boundary-types": "off" },
    },
    ...(vitest.overrides ?? []),
    {
      files: TEST_FILES,
      plugins: ["vitest"],
      rules: {
        "no-restricted-imports": "off",
        "react/no-clone-element": "off",
        "require-await": "off",
        "typescript/no-non-null-assertion": "off",
        "vitest/max-expects": "off",
        "vitest/require-top-level-describe": "off",
      },
    },
    {
      files: ["packages/retouche/src/server/deferred.ts"],
      rules: { "promise/avoid-new": "off" },
    },
  ],
  rules: {
    "func-style": "off",
    "import/consistent-type-specifier-style": "off",
    "jsx-a11y/prefer-tag-over-role": "off",
    "max-depth": ["error", { max: 3 }],
    "max-lines": [
      "error",
      { max: 400, skipBlankLines: true, skipComments: true },
    ],
    "max-lines-per-function": [
      "error",
      { IIFEs: true, max: 50, skipBlankLines: true, skipComments: true },
    ],
    "max-params": ["error", { max: 3 }],
    "no-await-in-loop": "off",
    "no-empty-function": ["error", { allow: ["arrowFunctions"] }],
    "no-plusplus": "off",
    "no-restricted-imports": ["error", { paths: [REACT_19_IMPORTS] }],
    "no-shadow": "off",
    "no-use-before-define": ["error", { functions: false }],
    "no-warning-comments": [
      "error",
      {
        location: "start",
        terms: ["todo", "fixme", "xxx", "oxlint-disable", "eslint-disable"],
      },
    ],
    "prefer-arrow-callback": ["error", { allowNamedFunctions: true }],
    "prefer-destructuring": "off",
    "react/forbid-dom-props": [
      "error",
      {
        forbid: ["onMouseEnter", "onPointerEnter"].map((propName) => ({
          message: HOVER_THROUGH_TARGET,
          propName,
        })),
      },
    ],
    "react/function-component-definition": "off",
    "react/jsx-handler-names": "off",
    "require-unicode-regexp": "off",
    "typescript/ban-ts-comment": [
      "error",
      { "ts-expect-error": true, "ts-ignore": true, "ts-nocheck": true },
    ],
    "typescript/consistent-return": "off",
    "typescript/consistent-type-assertions": [
      "error",
      { assertionStyle: "never" },
    ],
    "typescript/explicit-module-boundary-types": "error",
    "typescript/no-deprecated": [
      "error",
      { allow: [{ from: "lib", name: "keyCode" }] },
    ],
    "typescript/no-restricted-types": [
      "error",
      { types: { ReturnType: "Name the type instead." } },
    ],
    "typescript/no-unnecessary-condition": "error",
    "typescript/prefer-optional-chain": "error",
    "unicorn/import-style": "off",
    "unicorn/prefer-number-coercion": "off",
  },
});
