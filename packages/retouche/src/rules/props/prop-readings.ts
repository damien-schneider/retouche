import type { WatchedGroup } from "../class-groups";
import { ALWAYS_READ_PROPS } from "../define-config";
import {
  type GroupsOfKey,
  type PropFinding,
  propValueLabelSchema,
  type StyleDeclarations,
  styleFindings,
  styleLevelSchema,
  unsetValueSchema,
} from "./style-object";

export type CallProps = Readonly<StyleDeclarations>;

export type CompiledReading = "condition" | "style" | readonly WatchedGroup[];

export interface CompiledProps {
  exact: ReadonlyMap<string, CompiledReading>;
  patterns: readonly { pattern: RegExp; reading: CompiledReading }[];
}

interface PropsRead {
  callProps: CallProps;
  groupsOf: GroupsOfKey;
  props: CompiledProps;
}

function readingOf(
  { exact, patterns }: CompiledProps,
  prop: string
): CompiledReading | undefined {
  if (ALWAYS_READ_PROPS.has(prop)) {
    return undefined;
  }
  return (
    exact.get(prop) ??
    patterns.find(({ pattern }) => pattern.test(prop))?.reading
  );
}

function keyGroupsOf(
  { exact }: CompiledProps,
  groupsOf: GroupsOfKey
): GroupsOfKey {
  return (key: string): readonly WatchedGroup[] => {
    const declared = groupsOf(key);
    if (declared.length > 0) {
      return declared;
    }
    const reading = exact.get(key);
    return reading === undefined ||
      reading === "condition" ||
      reading === "style"
      ? []
      : reading;
  };
}

export function inlineStyleFindings(
  callProps: CallProps,
  groupsOf: GroupsOfKey
): PropFinding[] {
  const level = styleLevelSchema.safeParse(callProps.style);
  return level.success
    ? styleFindings(
        level.data,
        { groupsOf, inline: true, prop: "style", scope: [] },
        { ancestors: [callProps.style], within: [] }
      )
    : [];
}

export function propFindings({
  callProps,
  groupsOf,
  props,
}: PropsRead): PropFinding[] {
  if (props.exact.size === 0 && props.patterns.length === 0) {
    return [];
  }
  const keyGroups = keyGroupsOf(props, groupsOf);
  return Object.entries(callProps).flatMap(([prop, value]): PropFinding[] => {
    const reading = readingOf(props, prop);
    if (reading === undefined) {
      return [];
    }
    if (reading === "condition" || reading === "style") {
      const level = styleLevelSchema.safeParse(value);
      const scope = reading === "condition" ? [prop] : [];
      return level.success
        ? styleFindings(
            level.data,
            { groupsOf: keyGroups, inline: false, prop, scope },
            { ancestors: [value], within: [] }
          )
        : [];
    }
    return unsetValueSchema.safeParse(value).success
      ? []
      : [
          {
            groups: [...reading],
            label: `${prop}=${propValueLabelSchema.parse(value)}`,
            target: { kind: "prop", prop },
          },
        ];
  });
}
