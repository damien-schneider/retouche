import { z } from "zod";

import { WATCHED_GROUPS } from "./class-groups";

const watchedGroupSchema = z.enum(WATCHED_GROUPS);

const allowEntrySchema = z
  .strictObject({
    classes: z.array(z.string().min(1)).optional(),
    component: z.string().min(1).optional(),
    corners: z.literal(true).optional(),
    properties: z.array(watchedGroupSchema).optional(),
  })
  .refine(
    (entry) =>
      (entry.classes ?? []).length > 0 ||
      (entry.properties ?? []).length > 0 ||
      entry.corners === true,
    {
      message:
        "An allow entry needs `classes`, `properties` or `corners` to let anything through.",
    }
  );

const propReadingSchema = z.union(
  [
    z.literal("condition"),
    z.literal("style"),
    watchedGroupSchema,
    z.array(watchedGroupSchema).min(1),
  ],
  {
    error:
      'Map the prop to a typography property such as "font-size", a list of them, "style" or "condition".',
  }
);

export const ALWAYS_READ_PROPS = new Set(["className", "style"]);

const propsSchema = z.record(z.string().min(1), propReadingSchema).superRefine(
  (props, context) => {
    for (const prop of Object.keys(props)) {
      if (ALWAYS_READ_PROPS.has(prop)) {
        context.addIssue({
          code: "custom",
          message: `\`${prop}\` is always read: leave it out of \`props\`.`,
          path: [prop],
        });
      }
    }
  },
  // Zod skips a refinement once a value fails, and the panel lists every issue at once.
  // Only `props` that is not a record at all leaves no keys to check.
  { when: ({ issues }) => issues.every(({ path }) => (path?.length ?? 0) > 0) }
);

export const retoucheConfigSchema = z.strictObject({
  allow: z.array(allowEntrySchema).optional(),
  components: z.array(z.string().min(1)).min(1),
  props: propsSchema.optional(),
});

export type PropReading = z.infer<typeof propReadingSchema>;

export const mantineProps = {
  c: "text-color",
  ff: "font-family",
  fs: "font-style",
  fw: "font-weight",
  fz: "font-size",
  lh: "line-height",
  lts: "letter-spacing",
  td: "text-decoration",
  tt: "text-transform",
} satisfies Record<string, PropReading>;

export const chakraProps = {
  "_*": "condition",
  color: "text-color",
  css: "style",
  font: [
    "font-style",
    "font-weight",
    "font-size",
    "line-height",
    "font-family",
  ],
  fontFamily: "font-family",
  fontSize: "font-size",
  fontStyle: "font-style",
  fontVariant: "font-variant-numeric",
  fontVariantNumeric: "font-variant-numeric",
  fontWeight: "font-weight",
  letterSpacing: "letter-spacing",
  lineHeight: "line-height",
  sx: "style",
  textDecor: "text-decoration",
  textDecoration: "text-decoration",
  textDecorationColor: "text-decoration",
  textDecorationLine: "text-decoration",
  textDecorationStyle: "text-decoration",
  textDecorationThickness: "text-decoration",
  textStyle: [
    "font-size",
    "line-height",
    "font-weight",
    "letter-spacing",
    "font-family",
  ],
  textTransform: "text-transform",
  textUnderlineOffset: "text-decoration",
  textUnderlinePosition: "text-decoration",
  WebkitTextFillColor: "text-color",
} satisfies Record<string, PropReading>;

export const muiProps = {
  fontFamily: "font-family",
  fontStyle: "font-style",
  fontWeight: "font-weight",
  letterSpacing: "letter-spacing",
  lineHeight: "line-height",
  sx: "style",
  textTransform: "text-transform",
  typography: [
    "font-family",
    "font-size",
    "font-weight",
    "line-height",
    "letter-spacing",
    "text-transform",
  ],
} satisfies Record<string, PropReading>;

export type RetoucheConfig = z.infer<typeof retoucheConfigSchema>;
export type AllowEntry = z.infer<typeof allowEntrySchema>;

export function defineConfig(config: RetoucheConfig): RetoucheConfig {
  return config;
}
