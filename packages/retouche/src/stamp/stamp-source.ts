import MagicString, { type SourceMap } from "magic-string";

import { blobHash } from "./blob-hash";
import { type HostElement, hostElements } from "./host-elements";
import { isPageTag } from "./page-tags";
import { STAMP_ATTRIBUTE, writeStamp } from "./stamp";
import { isStampedFile } from "./stamped-files";

export interface StampedSource {
  code: string;
  map: SourceMap;
}

export interface StampedElement {
  element: HostElement;
  stamp: string;
}

/**
 * The elements a build stamps in this file, and with what. `code` must be the file as it is on
 * disk: anything else has no name in Git.
 */
export function stampedElements(
  code: string,
  fileName: string
): StampedElement[] {
  if (!code.includes("<") || !isStampedFile(fileName)) {
    return [];
  }
  const blob = blobHash(code);
  const elements = hostElements(code, fileName) ?? [];
  return elements.flatMap((element, index) =>
    element.hasStamp || !isPageTag(element.tag)
      ? []
      : [{ element, stamp: writeStamp({ blob, index }) }]
  );
}

export function stampSource(
  code: string,
  fileName: string
): StampedSource | null {
  const elements = stampedElements(code, fileName);
  if (elements.length === 0) {
    return null;
  }
  const stamped = new MagicString(code);
  for (const { element, stamp } of elements) {
    // First, so a spread wins. The only stamp a spread can bring is one the caller wrote on its
    // own element and had cloned in here, and the caller's file says more than a shared one.
    stamped.appendLeft(element.insertAt, ` ${STAMP_ATTRIBUTE}="${stamp}"`);
  }
  return {
    code: stamped.toString(),
    map: stamped.generateMap({
      hires: "boundary",
      includeContent: true,
      source: fileName,
    }),
  };
}
