import { timingSafeEqual } from "node:crypto";

export function isSameSecret(sent: string | null, secret: string): boolean {
  const sentBytes = Buffer.from(sent ?? "");
  const secretBytes = Buffer.from(secret);
  return (
    sentBytes.length === secretBytes.length &&
    timingSafeEqual(sentBytes, secretBytes)
  );
}
