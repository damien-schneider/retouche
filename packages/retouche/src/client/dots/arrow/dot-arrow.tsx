import { handArrow } from "../../../hand-arrow";

export const ARROW = { label: 18, reach: 16, size: 11 } as const;

export const AIMS = {
  "down-left": { x: -1, y: 1 },
  "down-right": { x: 1, y: 1 },
  "up-left": { x: -1, y: -1 },
  "up-right": { x: 1, y: -1 },
} as const;

export type Aim = keyof typeof AIMS;

interface PageSize {
  height: number;
  width: number;
}

const LABEL_REACH = ARROW.reach + ARROW.label / 2;

export function measurePage(): PageSize {
  const page = document.documentElement;
  return { height: page.scrollHeight, width: page.scrollWidth };
}

// The label sits on the far side of the tip, so a direction turns when the label would cross the page edge behind it.
function turnedInside(direction: number, tip: number, size: number): number {
  const isOut =
    direction > 0 ? tip - LABEL_REACH < 0 : tip + LABEL_REACH > size;
  return isOut ? -direction : direction;
}

export function aimInside(
  preferred: Aim,
  tip: { x: number; y: number },
  page: PageSize
): Aim {
  const { x, y } = AIMS[preferred];
  const vertical = turnedInside(y, tip.y, page.height) > 0 ? "down" : "up";
  const horizontal = turnedInside(x, tip.x, page.width) > 0 ? "right" : "left";
  return `${vertical}-${horizontal}` as const;
}

export function DotArrow({ seed }: { seed: string }) {
  const { head, shaft } = handArrow(seed, ARROW.size);
  return (
    <svg
      aria-hidden="true"
      className="dt-dot-arrow"
      viewBox={`0 0 ${ARROW.size} ${ARROW.size}`}
    >
      <path d={shaft} pathLength={1} />
      <path d={head} pathLength={1} />
    </svg>
  );
}
