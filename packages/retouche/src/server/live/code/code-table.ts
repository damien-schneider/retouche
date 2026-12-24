import { z } from "zod";

import { liveCodePlaceSchema } from "../../../live/live-protocol";
import { stampSchema } from "../../../stamp/stamp";

/** What `retouche code` writes at build time, and the app's route reads. */
export const codeTableSchema = z.object({
  format: z.literal("retouche-code"),
  /** Stamp to the source of the element that carries it. */
  places: z.record(stampSchema, liveCodePlaceSchema),
  version: z.literal(1),
});

export type CodeTable = z.infer<typeof codeTableSchema>;

/** The table as an app reads it: the text of the file, or what importing it gives. */
export const readCodeTableSchema = z.union([
  codeTableSchema,
  z
    .string()
    .transform((text) => {
      const value: unknown = JSON.parse(text);
      return value;
    })
    .pipe(codeTableSchema),
]);
