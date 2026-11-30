import { z } from "zod";

import type { WatchedGroup } from "../class-groups";

export type StylePath = readonly (number | string)[];

export type PropTarget =
  | { kind: "prop"; prop: string }
  | {
      kind: "style";
      prop: string;
      property: string;
      scope: string;
      within: StylePath;
    };

export interface PropFinding {
  groups: WatchedGroup[];
  label: string;
  target: PropTarget;
}

export type GroupsOfKey = (key: string) => readonly WatchedGroup[];

export const styleSchema = z.record(z.string(), z.unknown());

export type StyleDeclarations = z.infer<typeof styleSchema>;

export const styleLevelSchema = z.union([z.array(z.unknown()), styleSchema]);

export type StyleLevel = z.infer<typeof styleLevelSchema>;

const COMPACT_ENTRIES = 6;

const appliedValueSchema = z.union([z.string().trim().min(1), z.number()]);

export const unsetValueSchema = z.union([
  z.undefined(),
  z.null(),
  z.literal(false),
  z.string().trim().max(0),
]);

const scalarSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);

const compactValueSchema = z.union([
  z
    .array(scalarSchema)
    .min(1)
    .max(COMPACT_ENTRIES)
    .transform(
      (items) => `[${items.map((item) => JSON.stringify(item)).join(", ")}]`
    ),
  z
    .record(z.string(), scalarSchema)
    .refine((record) => {
      const size = Object.keys(record).length;
      return size > 0 && size <= COMPACT_ENTRIES;
    })
    .transform(
      (record) =>
        `{ ${Object.entries(record)
          .map(([key, item]) => `${key}: ${JSON.stringify(item)}`)
          .join(", ")} }`
    ),
]);

const shownValueSchema = z.union([
  z.union([z.string(), z.number(), z.boolean()]).transform(String),
  compactValueSchema,
  z.unknown().transform(() => "…"),
]);

export const propValueLabelSchema = z.union([
  z.string().transform((value) => JSON.stringify(value)),
  z.union([z.number(), z.boolean()]).transform((value) => `{${String(value)}}`),
  compactValueSchema.transform((value) => `{${value}}`),
  z.unknown().transform(() => "{…}"),
]);

export interface StyleWalk {
  groupsOf: GroupsOfKey;
  inline: boolean;
  prop: string;
  scope: readonly string[];
}

export interface StylePlace {
  ancestors: readonly unknown[];
  within: StylePath;
}

interface StyleEntry {
  entry: unknown;
  property: string | null;
  step: number | string;
}

function styleEntries(level: StyleLevel): StyleEntry[] {
  return Array.isArray(level)
    ? level.map((entry, step) => ({ entry, property: null, step }))
    : Object.entries(level).map(([property, entry]) => ({
        entry,
        property,
        step: property,
      }));
}

function scopeOf(walk: StyleWalk, within: StylePath): string {
  return [
    ...walk.scope,
    ...within.filter((step): step is string => typeof step === "string"),
  ].join(" ");
}

export function styleFindings(
  level: StyleLevel,
  walk: StyleWalk,
  { ancestors, within }: StylePlace
): PropFinding[] {
  return styleEntries(level).flatMap(
    ({ entry, property, step }): PropFinding[] => {
      const groups = property === null ? [] : walk.groupsOf(property);
      if (property !== null && groups.length > 0) {
        const applied = walk.inline
          ? appliedValueSchema.safeParse(entry).success
          : !unsetValueSchema.safeParse(entry).success;
        if (!applied) {
          return [];
        }
        const scope = scopeOf(walk, within);
        const declared = `${property}: ${shownValueSchema.parse(entry)}`;
        return [
          {
            groups: [...groups],
            label: scope === "" ? declared : `${scope} { ${declared} }`,
            target: { kind: "style", prop: walk.prop, property, scope, within },
          },
        ];
      }
      const nested = styleLevelSchema.safeParse(entry);
      return nested.success &&
        (!walk.inline || property === null) &&
        !ancestors.includes(entry)
        ? styleFindings(nested.data, walk, {
            ancestors: [...ancestors, entry],
            within: [...within, step],
          })
        : [];
    }
  );
}
