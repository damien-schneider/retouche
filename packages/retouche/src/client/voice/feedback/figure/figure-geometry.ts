import { type HandArrow, handArrow } from "../../../../hand-arrow";
import type { VoiceRect } from "../../../../protocol";

export interface ShotSize {
  height: number;
  width: number;
}

export interface FigureOutline extends VoiceRect {
  radius: number;
}

export interface FigureArrow extends HandArrow {
  aimX: number;
  aimY: number;
  size: number;
  x: number;
  y: number;
}

export interface FigurePlan {
  arrow: FigureArrow | null;
  outline: FigureOutline;
  stroke: number;
}

const OUTLINE_SHARE = { pad: 0.012, radius: 0.016 } as const;
const ARROW_SHARE = { gap: 0.012, least: 0.05, most: 0.12 } as const;
const STROKE = { least: 2, share: 0.005 } as const;
// The arrow and its halo, as multiples of the plan's stroke.
export const ARROW_STROKES = { halo: 3, ink: 1.4 } as const;
// A thumbnail shows its element with room around it, and never zooms past a twelfth of the page.
const THUMB = { leastShare: 1 / 12, room: 1.3 } as const;

function outlineOf(rect: VoiceRect, shot: ShotSize): FigureOutline {
  const pad = shot.width * OUTLINE_SHARE.pad;
  return {
    height: rect.height + pad * 2,
    radius: shot.width * OUTLINE_SHARE.radius,
    width: rect.width + pad * 2,
    x: rect.x - pad,
    y: rect.y - pad,
  };
}

function arrowOf(
  outline: FigureOutline,
  shot: ShotSize,
  seed: string
): FigureArrow | null {
  const left = outline.x;
  const right = shot.width - (outline.x + outline.width);
  const top = outline.y;
  const bottom = shot.height - (outline.y + outline.height);
  const fromLeft = left >= right;
  const fromAbove = top >= bottom;
  const gap = shot.width * ARROW_SHARE.gap;
  const room =
    Math.min(fromLeft ? left : right, fromAbove ? top : bottom) - gap * 2;
  const size = Math.min(shot.width * ARROW_SHARE.most, room);
  if (size < shot.width * ARROW_SHARE.least) {
    return null;
  }
  const aimX = fromLeft ? 1 : -1;
  const aimY = fromAbove ? 1 : -1;
  const tipX = (fromLeft ? outline.x : outline.x + outline.width) - aimX * gap;
  const tipY =
    (fromAbove ? outline.y : outline.y + outline.height) - aimY * gap;
  return {
    ...handArrow(seed, size),
    aimX,
    aimY,
    size,
    x: tipX - aimX * size,
    y: tipY - aimY * size,
  };
}

export function planFigure(options: {
  rect: VoiceRect;
  seed: string;
  shot: ShotSize;
}): FigurePlan {
  const { rect, seed, shot } = options;
  const outline = outlineOf(rect, shot);
  return {
    arrow: arrowOf(outline, shot, seed),
    outline,
    stroke: Math.max(STROKE.least, shot.width * STROKE.share),
  };
}

export interface ThumbCrop {
  image: { left: string; top: string; width: string };
  mark: { height: string; left: string; top: string; width: string };
}

// Places the shot inside a square tile so the element sits centred in it, as shares of the tile.
export function thumbCrop(rect: VoiceRect, shot: ShotSize): ThumbCrop {
  const side =
    Math.max(rect.width, rect.height, shot.width * THUMB.leastShare) *
    THUMB.room;
  const left = side / 2 - (rect.x + rect.width / 2);
  const top = side / 2 - (rect.y + rect.height / 2);
  const share = (length: number) => `${(length / side) * 100}%`;
  return {
    image: { left: share(left), top: share(top), width: share(shot.width) },
    mark: {
      height: share(rect.height),
      left: share(left + rect.x),
      top: share(top + rect.y),
      width: share(rect.width),
    },
  };
}

export interface FigureFocus {
  x: number;
  y: number;
}

export function focusOf({ outline }: FigurePlan, shot: ShotSize): FigureFocus {
  return {
    x: (outline.x + outline.width / 2) / shot.width,
    y: (outline.y + outline.height / 2) / shot.height,
  };
}
