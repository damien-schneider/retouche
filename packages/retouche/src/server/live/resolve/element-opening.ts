import type { WrittenElement } from "../../../stamp/written-elements";

const LINE_BREAK = /\r?\n/u;
const INDENT = /^[\t ]*/u;

function indentOf(text: string): number {
  return INDENT.exec(text)?.[0].length ?? 0;
}

export interface ElementOpening {
  code: string;
  /** Whether the element goes on after `code`. */
  isCut: boolean;
}

/** The first lines of an element, without the indent of the line it starts on. */
export function elementOpening(
  code: string,
  { column, end, start }: WrittenElement,
  { chars, lines: maxLines }: { chars: number; lines: number }
): ElementOpening {
  const indent = indentOf(code.slice(start - column, start));
  const lines = code.slice(start, end).split(LINE_BREAK, maxLines + 1);
  const opening = lines
    .slice(0, maxLines)
    .map((text) => text.slice(Math.min(indent, indentOf(text))))
    .join("\n");
  return {
    code: opening.slice(0, chars),
    isCut: lines.length > maxLines || opening.length > chars,
  };
}
