import type { CaptionLine, Captions } from "../app/contract.gen";

/** Two are read. One more is on its way out. */
const DRAWN = 3;

export interface ShownCaptions {
  isLeaving: boolean;
  /** The last one is under way. */
  lines: CaptionLine[];
}

export const NOTHING_SHOWN: ShownCaptions = { isLeaving: true, lines: [] };

export function lineKey({ id }: CaptionLine): string {
  return `${id.sentence}-${id.row}`;
}

/** Keeps the lines that go for the time they take to leave. */
export function shownAfter(
  before: ShownCaptions,
  { lines }: Captions
): ShownCaptions {
  if (lines.length === 0) {
    return { ...before, isLeaving: true };
  }
  const still = new Set(lines.map(lineKey));
  const gone = before.isLeaving
    ? []
    : before.lines.filter((line) => !still.has(lineKey(line)));
  return { isLeaving: false, lines: [...gone, ...lines].slice(-DRAWN) };
}
