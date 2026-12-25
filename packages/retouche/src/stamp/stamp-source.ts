import MagicString, { type SourceMap } from "magic-string";

import { blobHash } from "./blob-hash";
import { isPageTag } from "./page-tags";
import { STAMP_ATTRIBUTE, writeStamp } from "./stamp";
import { isStampedFile } from "./stamped-files";
import { type WrittenElement, writtenElements } from "./written-elements";

export interface StampOptions {
  /**
   * Packages whose components get a stamp too, like `["@acme/ui"]`. Name only packages that pass
   * the props they don't know to a page element: the stamp is one more prop, `data-rt`.
   */
  components?: readonly string[];
}

export interface StampedSource {
  code: string;
  map: SourceMap;
}

export interface StampedElement {
  element: WrittenElement;
  stamp: string;
}

function isFromOneOf(packages: readonly string[], module: string): boolean {
  return packages.some(
    (name) => module === name || module.startsWith(`${name}/`)
  );
}

/**
 * The elements a build may stamp in this file, and with what. `isMarked` says it of a component,
 * by the module it comes from. `code` must be the file as it is on disk: anything else has no
 * name in Git.
 */
export function stampedElements(
  code: string,
  fileName: string,
  isMarked: (module: string) => boolean
): StampedElement[] {
  if (!code.includes("<") || !isStampedFile(fileName)) {
    return [];
  }
  const blob = blobHash(code);
  const elements = writtenElements(code, fileName) ?? [];
  return elements.flatMap((element, index) => {
    const { drawn, hasStamp } = element;
    const isStampable =
      drawn.kind === "tag" ? isPageTag(drawn.tag) : isMarked(drawn.from);
    return hasStamp || !isStampable
      ? []
      : [{ element, stamp: writeStamp({ blob, index }) }];
  });
}

export function stampSource(
  code: string,
  fileName: string,
  { components = [] }: StampOptions = {}
): StampedSource | null {
  const elements = stampedElements(code, fileName, (module) =>
    isFromOneOf(components, module)
  );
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
