import { z } from "zod";

import { failure, type RouteOutcome } from "./json-response";

export const MAX_BODY_BYTES = 25 * 1024 * 1024;

export const BODY_LIMIT_ERROR = "Retouche requests are limited to 25 MB.";

/** The whole body, or null as soon as it passes `maxBytes`, so no more than that is ever held. */
export async function readCappedBytes(
  { body, headers }: Pick<Request | Response, "body" | "headers">,
  maxBytes: number
): Promise<Buffer<ArrayBuffer> | null> {
  if (Number(headers.get("content-length")) > maxBytes) {
    return null;
  }
  if (body === null) {
    return Buffer.alloc(0);
  }
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      return Buffer.concat(chunks);
    }
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
}

export async function readJson<T>(
  request: Request,
  schema: z.ZodType<T>
): Promise<RouteOutcome<T>> {
  let body: unknown;
  try {
    const bytes = await readCappedBytes(request, MAX_BODY_BYTES);
    if (bytes === null) {
      return failure(BODY_LIMIT_ERROR, 413);
    }
    body = JSON.parse(bytes.toString("utf-8"));
  } catch {
    return failure("Retouche expected a JSON body.", 400);
  }
  const parsed = schema.safeParse(body);
  return parsed.success
    ? { ok: true, value: parsed.data }
    : failure(`Invalid request: ${z.prettifyError(parsed.error)}`, 400);
}
