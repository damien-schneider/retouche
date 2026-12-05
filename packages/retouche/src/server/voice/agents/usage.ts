import { z } from "zod";

const unreadable = z.unknown().transform(() => null);

export function lenient<T extends z.ZodType>(
  schema: T
): z.ZodType<z.output<T> | null> {
  return z
    .union([schema, unreadable])
    .optional()
    .transform((value) => value ?? null);
}

export const tokenCount = lenient(z.number().int().nonnegative());

export const usdAmount = lenient(z.number().nonnegative());

export function addTokens(...counts: (number | null)[]): number | null {
  const known = counts.filter((count) => count !== null);
  return known.length === 0
    ? null
    : known.reduce((total, count) => total + count, 0);
}
