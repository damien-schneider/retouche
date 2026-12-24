import { createHash } from "node:crypto";

// The name Git gives this content. Git usually keeps LF whatever the checkout has, so a build
// on Windows and one on Linux name the same version.
export function blobHash(content: string): string {
  const stored = content.replaceAll("\r\n", "\n");
  return createHash("sha1")
    .update(`blob ${Buffer.byteLength(stored)}\0`)
    .update(stored)
    .digest("hex");
}
