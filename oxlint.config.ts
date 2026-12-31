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
const REACT_19_2_IMPORTS = {
  importNames: ["Activity", "useEffectEvent"],
  message:
    "React 19.0 and 19.1 lack it, and the overlay runs on the app's React: use client/use-latest-event.ts for an effect event.",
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
  patterns: { group: string[]; message: string }[],
  paths = [REACT_19_IMPORTS, REACT_19_2_IMPORTS]
): ["error", object] {
  return ["error", { paths, patterns: [PACKAGE_MOTION, ...patterns] }];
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
  ignorePatterns: ["**/*.gen.ts", "apps/desktop/{dist,target}/**"],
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
        "no-restricted-imports": restrictedImports([], [REACT_19_IMPORTS]),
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
      // Where printing is the job: scripts, what the terminal and the page's console are told, and the app's own logs held quiet.
      files: [
        "scripts/**",
        "apps/mac/scripts/**",
        "apps/desktop/scripts/**",
        `${SRC}/live/retouche-live.tsx`,
        `${SRC}/retouche.tsx`,
        `${SRC}/server/handler.ts`,
        `${SRC}/server/live/route/live-code.ts`,
        `${SRC}/server/live/route/live-route.ts`,
        `${SRC}/server/live/route/live-transcriber.ts`,
        `${SRC}/client/code/element-source.ts`,
        `${SRC}/client/code/written/unrecorded-element.test.ts`,
      ],
      rules: { "no-console": "off" },
    },
    {
      files: ["packages/retouche/src/server/deferred.ts"],
      rules: { "promise/avoid-new": "off" },
    },
  ],
  rules: {
    // A switch names every case of its union: typescript/switch-exhaustiveness-check.
    "default-case": "off",
    "func-style": "off",
    "import/consistent-type-specifier-style": "off",
    "import/export": "error",
    "import/named": "error",
    "import/no-anonymous-default-export": "error",
    "import/no-commonjs": "error",
    "import/no-dynamic-require": "error",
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
    "no-console": "error",
    "no-empty-function": ["error", { allow: ["arrowFunctions"] }],
    "no-implicit-coercion": "error",
    "no-nested-ternary": "error",
    "no-plusplus": "off",
    "no-restricted-imports": ["error", { paths: [REACT_19_IMPORTS] }],
    "no-use-before-define": ["error", { functions: false }],
    "no-useless-assignment": "error",
    "no-warning-comments": [
      "error",
      {
        location: "start",
        terms: ["todo", "fixme", "xxx", "oxlint-disable", "eslint-disable"],
      },
    ],
    "prefer-arrow-callback": ["error", { allowNamedFunctions: true }],
    "prefer-destructuring": "off",
    "promise/catch-or-return": "error",
    "promise/no-return-in-finally": "error",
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
    "react/no-unknown-property": "error",
    "react/require-render-return": "error",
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
      {
        allow: [
          // The only copy left on a plain http host, where navigator.clipboard is missing.
          { from: "lib", name: "execCommand" },
          { from: "lib", name: "keyCode" },
        ],
      },
    ],
    "typescript/no-generated-empty-object-type": "error",
    "typescript/no-require-imports": "error",
    "typescript/no-restricted-types": [
      "error",
      { types: { ReturnType: "Name the type instead." } },
    ],
    "typescript/no-unnecessary-condition": "error",
    // An empty string, a zero and a missing value each say which one they mean.
    "typescript/strict-boolean-expressions": [
      "error",
      {
        allowAny: false,
        allowNullableBoolean: false,
        allowNullableNumber: false,
        allowNullableObject: true,
        allowNullableString: false,
        allowNumber: false,
        allowString: false,
      },
    ],
    "typescript/no-unsafe-enum-assignment": "error",
    "typescript/prefer-optional-chain": "error",
    "typescript/switch-exhaustiveness-check": [
      "error",
      {
        allowDefaultCaseForExhaustiveSwitch: false,
        requireDefaultForNonUnion: true,
      },
    ],
    "unicorn/explicit-length-check": "error",
    "unicorn/import-style": "off",
    "unicorn/no-immediate-mutation": "error",
    "unicorn/no-process-exit": "error",
    "unicorn/no-useless-iterator-to-array": "error",
    "unicorn/prefer-number-coercion": "off",
    "unicorn/prefer-string-raw": "error",
    "unicorn/prefer-top-level-await": "error",
  },
});
