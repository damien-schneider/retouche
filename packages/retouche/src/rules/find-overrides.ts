import { z } from "zod";

import {
  classGroupsOf,
  isWatchedGroup,
  type WatchedGroup,
} from "./class-groups";
import { arbitraryProperty, classTokens, parseClassToken } from "./class-token";
import type { PropReading, RetoucheConfig } from "./define-config";
import {
  type CallProps,
  type CompiledProps,
  type CompiledReading,
  inlineStyleFindings,
  propFindings,
} from "./props/prop-readings";
import type { PropFinding, PropTarget } from "./props/style-object";
import { isCustomProperty, propertyGroupsOf } from "./style-groups";

export type OverrideTarget = { kind: "class"; token: string } | PropTarget;
export interface Override {
  groups: WatchedGroup[];
  label: string;
  target: OverrideTarget;
}

type GroupsByName = ReadonlyMap<string, readonly WatchedGroup[]>;

export interface SheetGroups {
  classes: GroupsByName;
  customProperties: GroupsByName;
}

interface CompiledAllow {
  classes: RegExp[];
  component: string | null;
  corners: boolean;
  properties: WatchedGroup[];
}

export interface CompiledConfig {
  allow: CompiledAllow[];
  componentNames: readonly string[];
  props: CompiledProps;
}

interface CallSite {
  component: string;
  props: CallProps;
}

export const classNameSchema = z.string();

interface ClassedCallSite {
  className: string;
  component: string;
}

interface Candidate extends Override {
  utility: string | null;
}

interface KnownClasses {
  found: Map<string, Override[]>;
  sheetGroups: SheetGroups;
}

const REGEX_SPECIALS = /[.+?^${}()|[\]\\]/g;
const KNOWN_CLASS_NAMES_LIMIT = 4000;
const SVG_SUBJECT = /[_>+~]svg(?![\w-])/;

export const NO_SHEET_GROUPS: SheetGroups = {
  classes: new Map(),
  customProperties: new Map(),
};

const knownClasses = new WeakMap<CompiledConfig, KnownClasses>();

function globToRegExp(pattern: string): RegExp {
  const source = pattern
    .replaceAll(REGEX_SPECIALS, String.raw`\$&`)
    .replaceAll("*", ".*");
  return new RegExp(`^${source}$`);
}

function compiledReading(reading: PropReading): CompiledReading {
  return reading === "condition" ||
    reading === "style" ||
    Array.isArray(reading)
    ? reading
    : [reading];
}

function compiledProps(config: RetoucheConfig): CompiledProps {
  const entries = Object.entries(config.props ?? {});
  return {
    exact: new Map(
      entries
        .filter(([prop]) => !prop.includes("*"))
        .map(([prop, reading]) => [prop, compiledReading(reading)])
    ),
    patterns: entries
      .filter(([prop]) => prop.includes("*"))
      .toSorted(([first], [second]) => second.length - first.length)
      .map(([prop, reading]) => ({
        pattern: globToRegExp(prop),
        reading: compiledReading(reading),
      })),
  };
}

export function compileConfig(config: RetoucheConfig): CompiledConfig {
  const allow = (config.allow ?? []).map((entry) => ({
    classes: (entry.classes ?? []).map(globToRegExp),
    component: entry.component ?? null,
    corners: entry.corners ?? false,
    properties: entry.properties ?? [],
  }));
  return {
    allow,
    componentNames: [
      ...config.components,
      ...allow.flatMap(({ component }) => component ?? []),
    ],
    props: compiledProps(config),
  };
}

function declaredGroups(
  token: string,
  utility: string,
  { classes, customProperties }: SheetGroups
): readonly WatchedGroup[] | undefined {
  const property = arbitraryProperty(utility);
  return (
    classes.get(token) ??
    classes.get(utility) ??
    (property === null ? undefined : customProperties.get(property))
  );
}

export function watchedGroupsOf(
  token: string,
  sheetGroups: SheetGroups
): WatchedGroup[] {
  const { utility, variants } = parseClassToken(token);
  if (variants.some((variant) => SVG_SUBJECT.test(variant))) {
    return [];
  }
  const declared = declaredGroups(token, utility, sheetGroups);
  const groups = classGroupsOf(utility, declared);
  if (groups.length > 0) {
    return groups.filter(isWatchedGroup);
  }
  return [...(declared ?? [])];
}

export function allowsCorners(
  config: CompiledConfig,
  component: string | null
): boolean {
  return config.allow.some(
    (entry) =>
      entry.corners &&
      (entry.component === null || entry.component === component)
  );
}

function allows(
  entry: CompiledAllow,
  component: string,
  { groups, utility }: Candidate
): boolean {
  if (entry.component !== null && entry.component !== component) {
    return false;
  }
  const matchesClass =
    utility !== null && entry.classes.some((pattern) => pattern.test(utility));
  return (
    matchesClass || groups.every((group) => entry.properties.includes(group))
  );
}

function overridesOf(
  config: CompiledConfig,
  component: string,
  candidates: Candidate[]
): Override[] {
  return candidates
    .filter(
      (candidate) =>
        candidate.groups.length > 0 &&
        !config.allow.some((entry) => allows(entry, component, candidate))
    )
    .map(({ groups, label, target }) => ({ groups, label, target }));
}

function classCandidates(
  className: string,
  sheetGroups: SheetGroups
): Candidate[] {
  return classTokens(className).map((token) => ({
    groups: watchedGroupsOf(token, sheetGroups),
    label: token,
    target: { kind: "class", token },
    utility: parseClassToken(token).utility,
  }));
}

function knownFor(
  config: CompiledConfig,
  sheetGroups: SheetGroups
): Map<string, Override[]> {
  const known = knownClasses.get(config);
  if (known?.sheetGroups === sheetGroups) {
    return known.found;
  }
  const found = new Map<string, Override[]>();
  knownClasses.set(config, { found, sheetGroups });
  return found;
}

function classOverrides(
  config: CompiledConfig,
  { className, component }: ClassedCallSite,
  sheetGroups: SheetGroups
): Override[] {
  const known = knownFor(config, sheetGroups);
  const key = `${component} ${className}`;
  const cached = known.get(key);
  if (cached) {
    return cached;
  }
  const found = overridesOf(
    config,
    component,
    classCandidates(className, sheetGroups)
  );
  if (known.size >= KNOWN_CLASS_NAMES_LIMIT) {
    known.clear();
  }
  known.set(key, found);
  return found;
}

function withoutUtility(finding: PropFinding): Candidate {
  return { ...finding, utility: null };
}

function styleGroups(
  property: string,
  { customProperties }: SheetGroups
): WatchedGroup[] {
  const groups = isCustomProperty(property)
    ? (customProperties.get(property) ?? [])
    : propertyGroupsOf(property);
  return groups.filter(isWatchedGroup);
}

export function findOverrides(
  config: CompiledConfig,
  { component, props }: CallSite,
  sheetGroups: SheetGroups = NO_SHEET_GROUPS
): Override[] {
  const className = classNameSchema.safeParse(props.className);
  const fromClasses = className.success
    ? classOverrides(
        config,
        { className: className.data, component },
        sheetGroups
      )
    : [];
  const groupsOf = (property: string) => styleGroups(property, sheetGroups);
  const fromProps = overridesOf(
    config,
    component,
    [
      ...inlineStyleFindings(props, groupsOf),
      ...propFindings({ callProps: props, groupsOf, props: config.props }),
    ].map(withoutUtility)
  );
  return fromProps.length > 0 ? [...fromClasses, ...fromProps] : fromClasses;
}
