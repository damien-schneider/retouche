import type { Props } from "bippy";

import { classTokens } from "../../../rules/class-token";
import {
  classNameSchema,
  type Override,
  type OverrideTarget,
} from "../../../rules/find-overrides";
import type { CallProps } from "../../../rules/props/prop-readings";
import {
  type StyleLevel,
  styleLevelSchema,
  type StylePath,
} from "../../../rules/props/style-object";

export interface PropsSwap {
  original: Props;
  stripped: Props;
}

function propOf(target: OverrideTarget): string {
  return target.kind === "class" ? "className" : target.prop;
}

function targetsByProp(
  overrides: readonly Override[]
): Map<string, OverrideTarget[]> {
  const byProp = new Map<string, OverrideTarget[]>();
  for (const { target } of overrides) {
    const prop = propOf(target);
    byProp.set(prop, [...(byProp.get(prop) ?? []), target]);
  }
  return byProp;
}

function withoutKey(
  level: StyleLevel,
  within: StylePath,
  key: string
): StyleLevel {
  const [step, ...rest] = within;
  const entries = Object.entries(level).flatMap(
    ([name, entry]): [string, unknown][] => {
      if (step === undefined) {
        return name === key ? [] : [[name, entry]];
      }
      if (name !== String(step)) {
        return [[name, entry]];
      }
      const nested = styleLevelSchema.safeParse(entry);
      return [
        [name, nested.success ? withoutKey(nested.data, rest, key) : entry],
      ];
    }
  );
  return Array.isArray(level)
    ? entries.map(([, entry]) => entry)
    : Object.fromEntries(entries);
}

function withoutStyleKeys(
  level: StyleLevel,
  targets: readonly OverrideTarget[]
): StyleLevel {
  let stripped = level;
  for (const target of targets) {
    if (target.kind === "style") {
      stripped = withoutKey(stripped, target.within, target.property);
    }
  }
  return stripped;
}

export function swapProps(
  props: CallProps,
  overrides: readonly Override[]
): PropsSwap {
  const original: Props = {};
  const stripped: Props = {};
  for (const [prop, targets] of targetsByProp(overrides)) {
    const value = props[prop];
    const className = classNameSchema.safeParse(value);
    const style = styleLevelSchema.safeParse(value);
    const tokens = targets.flatMap((target) =>
      target.kind === "class" ? [target.token] : []
    );
    original[prop] = value;
    if (targets.some(({ kind }) => kind === "prop")) {
      stripped[prop] = undefined;
    } else if (className.success && tokens.length > 0) {
      stripped[prop] = classTokens(className.data)
        .filter((token) => !tokens.includes(token))
        .join(" ");
    } else {
      stripped[prop] = style.success
        ? withoutStyleKeys(style.data, targets)
        : value;
    }
  }
  return { original, stripped };
}
