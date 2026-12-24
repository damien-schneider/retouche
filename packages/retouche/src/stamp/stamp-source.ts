import MagicString, { type SourceMap } from "magic-string";

import { blobHash } from "./blob-hash";
import { hostElements } from "./host-elements";
import { isPageTag } from "./page-tags";
import { STAMP_ATTRIBUTE, writeStamp } from "./stamp";
import { isStampedFile } from "./stamped-files";

export interface StampedSource {
  code: string;
  map: SourceMap;
}

/** `code` must be the file as it is on disk: anything else has no name in Git. */
export function stampSource(
  code: string,
  fileName: string
): StampedSource | null {
  if (!code.includes("<") || !isStampedFile(fileName)) {
    return null;
  }
  const elements = hostElements(code, fileName) ?? [];
  const blob = blobHash(code);
  const stamped = new MagicString(code);
  for (const [index, element] of elements.entries()) {
    if (!element.hasStamp && isPageTag(element.tag)) {
      // First, so a spread wins. The only stamp a spread can bring is one the caller wrote on its
      // own element and had cloned in here, and the caller's file says more than a shared one.
      stamped.appendLeft(
        element.insertAt,
        ` ${STAMP_ATTRIBUTE}="${writeStamp({ blob, index })}"`
      );
    }
  }
  return stamped.hasChanged()
    ? {
        code: stamped.toString(),
        map: stamped.generateMap({
          hires: "boundary",
          includeContent: true,
          source: fileName,
        }),
      }
    : null;
}
