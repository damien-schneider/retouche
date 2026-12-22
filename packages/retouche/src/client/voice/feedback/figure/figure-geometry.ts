import { handArrow } from "../../../../hand-arrow";
import type { VoiceMoment, VoiceRect } from "../../../../protocol";
import type { Point } from "../../../../rules/corner-fit";

type MomentBoxes = Pick<VoiceMoment, "rect" | "rects">;

export interface ShotSize {
  height: number;
  width: number;
}

export interface FigureOutline extends VoiceRect {
  radius: number;
}

// Shaft and head as one path, so a single stroke draws them.
export interface FigureArrow {
  aimX: number;
  aimY: number;
  path: string;
  size: number;
  x: number;
  y: number;
}

// `outline` is the box around the marked words, `path` the outline drawn around each of their lines.
export interface FigurePlan {
  arrow: FigureArrow | null;
  outline: FigureOutline;
  path: string;
  stroke: number;
}

export interface Band {
  bottom: number;
  left: number;
  right: number;
  top: number;
}

type Bands = [Band, ...Band[]];

// The pad stays under half the element's line height, so an outline around a word keeps to its line.
// Its corners round by a fifth of its lowest padded line, as the site's 6px outline around a line of text,
// so a small word gets a box and not a pill. The share of the page caps it on tall lines.
const OUTLINE_SHARE = {
  lineHeight: 0.5,
  lineRadius: 0.2,
  pad: 0.012,
  radius: 0.008,
} as const;
// A short arrow, sized to point rather than to span the picture, like the site's pins.
const ARROW_SHARE = { gap: 0.012, least: 0.03, most: 0.06 } as const;
// About 1.75px once the screenshot of a wide screen fits its card, the width of the site's pin arrows.
const STROKE = { least: 2, share: 0.0037 } as const;

// The marks as multiples of the plan's stroke, flat like the site's pins and the dots' arrows:
// the arrow one line, the outline a little finer.
export const MARK_STROKES = { arrow: 1, outline: 0.85 } as const;

// A thumbnail shows its element with room around it, and never zooms past a twelfth of the page.
// Its mark curves by a sixteenth of the tile: 2px on its 32px.
const THUMB = { leastShare: 1 / 12, markRadius: 1 / 16, room: 1.3 } as const;

export function bandOf({ height, width, x, y }: VoiceRect): Band {
  return { bottom: y + height, left: x, right: x + width, top: y };
}

function hullOf(one: Band, other: Band): Band {
  return {
    bottom: Math.max(one.bottom, other.bottom),
    left: Math.min(one.left, other.left),
    right: Math.max(one.right, other.right),
    top: Math.min(one.top, other.top),
  };
}

function paddedBand(band: Band, pad: number): Band {
  return {
    bottom: band.bottom + pad,
    left: band.left - pad,
    right: band.right + pad,
    top: band.top - pad,
  };
}

// The part of a box the picture shows. An element can be far taller than the screen it was seen on.
export function clippedBand(band: Band, shot: ShotSize): Band {
  return {
    bottom: Math.min(band.bottom, shot.height),
    left: Math.max(band.left, 0),
    right: Math.min(band.right, shot.width),
    top: Math.max(band.top, 0),
  };
}

// An empty box, like the one an inline leaves at a line break, or one off the picture, has nothing to outline.
export function isOnShot(band: Band, shot: ShotSize): boolean {
  const hasArea = band.right > band.left && band.bottom > band.top;
  return (
    hasArea &&
    band.right > 0 &&
    band.bottom > 0 &&
    band.left < shot.width &&
    band.top < shot.height
  );
}

// The element's lines on the picture, top to bottom. Boxes whose middle falls on one line, like a bidi run, join it.
// Without a box on the picture, or in a session recorded before `rects`, the bounding box stands in.
function linesOf({ rect, rects = [] }: MomentBoxes, shot: ShotSize): Bands {
  const [first, ...rest] = rects
    .map(bandOf)
    .filter((band) => isOnShot(band, shot))
    .toSorted((one, other) => one.top - other.top);
  if (!first) {
    return [bandOf(rect)];
  }
  const joined: Bands = [first];
  let line = first;
  for (const box of rest) {
    if ((box.top + box.bottom) / 2 <= line.bottom) {
      line = hullOf(line, box);
      joined[joined.length - 1] = line;
    } else {
      line = box;
      joined.push(box);
    }
  }
  return joined;
}

function spansOverlap(one: Band, other: Band): boolean {
  return one.left < other.right && other.left < one.right;
}

// Padded lines whose spans overlap stack into one loop of the outline, split halfway between the lines,
// so the outline steps around the words. Lines that don't overlap, like a link's end and start, get a loop each.
function loopsOf(lines: Bands, pad: number): Band[][] {
  const loops: Band[][] = [];
  let previous: { band: Band; line: Band; loop: Band[] } | null = null;
  for (const line of lines) {
    const band = paddedBand(line, pad);
    if (previous && spansOverlap(previous.band, band)) {
      const seam = (previous.line.bottom + line.top) / 2;
      previous.band.bottom = seam;
      band.top = seam;
      previous.loop.push(band);
      previous = { band, line, loop: previous.loop };
    } else {
      const loop = [band];
      loops.push(loop);
      previous = { band, line, loop };
    }
  }
  return loops;
}

function boxAround([first, ...rest]: Bands): Band {
  let box = first;
  for (const line of rest) {
    box = hullOf(box, line);
  }
  return box;
}

function turnOf(from: Point, at: Point, to: Point): number {
  return (at.x - from.x) * (to.y - at.y) - (at.y - from.y) * (to.x - at.x);
}

// Clockwise around a stack of bands: down its right side, then up its left, keeping only the corners.
function contourOf(bands: Band[]): Point[] {
  const right = bands.flatMap(({ bottom, right: x, top }) => [
    { x, y: top },
    { x, y: bottom },
  ]);
  const left = bands.toReversed().flatMap(({ bottom, left: x, top }) => [
    { x, y: bottom },
    { x, y: top },
  ]);
  const points = [...right, ...left];
  return points.filter(
    (at, index) =>
      turnOf(ringPoint(points, index - 1), at, ringPoint(points, index + 1)) !==
      0
  );
}

function ringPoint(points: readonly Point[], index: number): Point {
  const point = points.at(index % points.length);
  if (!point) {
    throw new Error("A contour has no points");
  }
  return point;
}

function distanceOf(one: Point, other: Point): number {
  return Math.hypot(other.x - one.x, other.y - one.y);
}

function toward(from: Point, to: Point, length: number): Point {
  const share = length / distanceOf(from, to);
  return {
    x: from.x + (to.x - from.x) * share,
    y: from.y + (to.y - from.y) * share,
  };
}

function coordinates({ x, y }: Point): string {
  return `${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100}`;
}

// Each corner rounds by the radius, or by half its shorter side, as roundRect does.
function roundedPathOf(points: Point[], radius: number): string {
  const corners = points.map((at, index) => {
    const from = ringPoint(points, index - 1);
    const to = ringPoint(points, index + 1);
    const curve = Math.min(
      radius,
      distanceOf(from, at) / 2,
      distanceOf(at, to) / 2
    );
    const sweep = turnOf(from, at, to) > 0 ? 1 : 0;
    const end = coordinates(toward(at, to, curve));
    return {
      end,
      path: `L ${coordinates(toward(at, from, curve))} A ${curve} ${curve} 0 0 ${sweep} ${end}`,
    };
  });
  const [first, ...rest] = corners;
  if (!first) {
    return "";
  }
  return [
    `M ${first.end}`,
    ...rest.map(({ path }) => path),
    first.path,
    "Z",
  ].join(" ");
}

function outlinePathOf(
  lines: Bands,
  { pad, radius }: { pad: number; radius: number }
): string {
  return loopsOf(lines, pad)
    .map((loop) => roundedPathOf(contourOf(loop), radius))
    .join(" ");
}

function outlineOf(lines: Bands, pad: number, radius: number): FigureOutline {
  const box = paddedBand(boxAround(lines), pad);
  return {
    height: box.bottom - box.top,
    radius,
    width: box.right - box.left,
    x: box.left,
    y: box.top,
  };
}

// The arrow points at the corner of the first or last line, which a wrapped element's box corner may miss.
function arrowOf(
  {
    lines,
    outline,
    pad,
  }: { lines: Bands; outline: FigureOutline; pad: number },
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
  const aimX = fromLeft ? 1 : -1;
  const aimY = fromAbove ? 1 : -1;
  const end = paddedBand(
    fromAbove ? lines[0] : (lines.at(-1) ?? lines[0]),
    pad
  );
  const tipX = (fromLeft ? end.left : end.right) - aimX * gap;
  const tipY = (fromAbove ? end.top : end.bottom) - aimY * gap;
  const room =
    Math.min(
      fromLeft ? tipX : shot.width - tipX,
      fromAbove ? tipY : shot.height - tipY
    ) - gap;
  const size = Math.min(shot.width * ARROW_SHARE.most, room);
  if (size < shot.width * ARROW_SHARE.least) {
    return null;
  }
  const { head, shaft } = handArrow(seed, size);
  return {
    aimX,
    aimY,
    path: `${shaft} ${head}`,
    size,
    x: tipX - aimX * size,
    y: tipY - aimY * size,
  };
}

export function arrowTransform(arrow: FigureArrow): string {
  return `translate(${arrow.x} ${arrow.y}) scale(${arrow.aimX} ${arrow.aimY})`;
}

export function planFigure(options: {
  moment: MomentBoxes;
  seed: string;
  shot: ShotSize;
}): FigurePlan {
  const { moment, seed, shot } = options;
  const lines = linesOf(moment, shot);
  const lowest = Math.min(...lines.map(({ bottom, top }) => bottom - top));
  const pad = Math.min(
    shot.width * OUTLINE_SHARE.pad,
    lowest * OUTLINE_SHARE.lineHeight
  );
  const radius = Math.min(
    shot.width * OUTLINE_SHARE.radius,
    (lowest + 2 * pad) * OUTLINE_SHARE.lineRadius
  );
  const outline = outlineOf(lines, pad, radius);
  return {
    // An element off the picture, scrolled away or gone, leaves nothing to point at.
    arrow: isOnShot(lines[0], shot)
      ? arrowOf({ lines, outline, pad }, shot, seed)
      : null,
    outline,
    path: outlinePathOf(lines, { pad, radius }),
    stroke: Math.max(STROKE.least, shot.width * STROKE.share),
  };
}

// The image's place in the tile as shares of it, and the mark around the element's lines in shot units.
interface ThumbCrop {
  image: { left: string; top: string; width: string };
  mark: string;
}

// Places the shot inside a square tile so what it shows of the element sits centred in it, as shares of the tile.
// An element off the shot leaves the whole page in the tile, unmarked.
export function thumbCrop(moment: MomentBoxes, shot: ShotSize): ThumbCrop {
  const lines = linesOf(moment, shot);
  const isShown = isOnShot(lines[0], shot);
  const page = bandOf({ ...shot, x: 0, y: 0 });
  const box = isShown ? clippedBand(boxAround(lines), shot) : page;
  const width = box.right - box.left;
  const height = box.bottom - box.top;
  const side =
    Math.max(width, height, shot.width * THUMB.leastShare) * THUMB.room;
  const left = side / 2 - (box.left + width / 2);
  const top = side / 2 - (box.top + height / 2);
  const share = (length: number) => `${(length / side) * 100}%`;
  return {
    image: { left: share(left), top: share(top), width: share(shot.width) },
    mark: isShown
      ? outlinePathOf(lines, { pad: 0, radius: side * THUMB.markRadius })
      : "",
  };
}
