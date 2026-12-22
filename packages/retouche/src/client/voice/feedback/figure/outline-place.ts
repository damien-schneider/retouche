import {
  type Band,
  bandOf,
  clippedBand,
  type FigurePlan,
  isOnShot,
  type ShotSize,
} from "./figure-geometry";

// The outline over the picture, as shares of the shot, and the edge its name hangs from:
// the side of the picture the element sits in, so the name stays over the picture.
export interface OutlinePlace {
  align: "end" | "start";
  box: {
    borderRadius: string;
    height: string;
    left: string;
    top: string;
    width: string;
  };
  edge: string;
}

// Past this share of the picture, the outline leaves nothing around it to press for the full screen.
const MOST_SHARE = 0.9;

function percentOf(length: number, whole: number): string {
  return `${(length / whole) * 100}%`;
}

function shownOutline({ outline }: FigurePlan, shot: ShotSize): Band | null {
  const band = clippedBand(bandOf(outline), shot);
  return isOnShot(band, shot) ? band : null;
}

// Null when the outline has no part of the picture to itself: it is off the picture, or fills it.
export function outlinePlace(
  plan: FigurePlan,
  shot: ShotSize
): OutlinePlace | null {
  const band = shownOutline(plan, shot);
  if (band === null) {
    return null;
  }
  const { bottom, left, right, top } = band;
  const height = bottom - top;
  const width = right - left;
  if (width * height > shot.width * shot.height * MOST_SHARE) {
    return null;
  }
  const { radius } = plan.outline;
  const isEnd = left + width / 2 > shot.width / 2;
  return {
    align: isEnd ? "end" : "start",
    box: {
      borderRadius: `${percentOf(radius, width)} / ${percentOf(radius, height)}`,
      height: percentOf(height, shot.height),
      left: percentOf(left, shot.width),
      top: percentOf(top, shot.height),
      width: percentOf(width, shot.width),
    },
    edge: percentOf(isEnd ? shot.width - right : left, shot.width),
  };
}

export interface FigureFocus {
  x: number;
  y: number;
}

// The middle of what the picture shows of the element, or of the picture when it shows none of it.
export function focusOf(plan: FigurePlan, shot: ShotSize): FigureFocus {
  const band = shownOutline(plan, shot);
  return band === null
    ? { x: 0.5, y: 0.5 }
    : {
        x: (band.left + band.right) / 2 / shot.width,
        y: (band.top + band.bottom) / 2 / shot.height,
      };
}
