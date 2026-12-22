import { blobDataUrl } from "../../record/screens/blob-data-url";
import {
  type FigureArrow,
  type FigurePlan,
  MARK_STROKES,
  type ShotSize,
} from "./figure-geometry";

export type FigureContext = Pick<
  OffscreenCanvasRenderingContext2D,
  | "drawImage"
  | "fill"
  | "fillStyle"
  | "globalAlpha"
  | "lineCap"
  | "lineJoin"
  | "lineWidth"
  | "restore"
  | "save"
  | "scale"
  | "stroke"
  | "strokeStyle"
  | "translate"
>;

interface FigureDrawing {
  accent: string;
  image: CanvasImageSource;
  natural: ShotSize;
  plan: FigurePlan;
  shot: ShotSize;
}

// .dt-voice-mark in figure-styles.ts draws the outline on screen the same.
const OUTLINE_ALPHA = { fill: 0.08, line: 0.7 } as const;

function drawOutline(
  context: FigureContext,
  options: { accent: string; outline: Path2D; stroke: number }
): void {
  const { accent, outline, stroke } = options;
  context.fillStyle = accent;
  context.globalAlpha = OUTLINE_ALPHA.fill;
  context.fill(outline);
  context.strokeStyle = accent;
  context.globalAlpha = OUTLINE_ALPHA.line;
  context.lineWidth = stroke * MARK_STROKES.outline;
  context.stroke(outline);
  context.globalAlpha = 1;
}

function drawArrow(
  context: FigureContext,
  options: { accent: string; arrow: FigureArrow; stroke: number }
): void {
  const { accent, arrow, stroke } = options;
  context.translate(arrow.x, arrow.y);
  context.scale(arrow.aimX, arrow.aimY);
  context.lineCap = "round";
  context.lineJoin = "round";
  context.strokeStyle = accent;
  context.lineWidth = stroke * MARK_STROKES.arrow;
  context.stroke(new Path2D(arrow.path));
}

export function drawFigure(
  context: FigureContext,
  { accent, image, natural, plan, shot }: FigureDrawing
): void {
  const { arrow, path, stroke } = plan;
  context.drawImage(image, 0, 0);
  context.save();
  context.scale(natural.width / shot.width, natural.height / shot.height);
  drawOutline(context, { accent, outline: new Path2D(path), stroke });
  if (arrow) {
    drawArrow(context, { accent, arrow, stroke });
  }
  context.restore();
}

export async function composeFigure(options: {
  accent: string;
  imageUrl: string;
  plan: FigurePlan;
  shot: ShotSize;
}): Promise<string | null> {
  try {
    const response = await fetch(options.imageUrl);
    const bitmap = await createImageBitmap(await response.blob());
    const natural = { height: bitmap.height, width: bitmap.width };
    const canvas = new OffscreenCanvas(natural.width, natural.height);
    const context = canvas.getContext("2d");
    if (!context) {
      return null;
    }
    drawFigure(context, { ...options, image: bitmap, natural });
    bitmap.close();
    return await blobDataUrl(await canvas.convertToBlob({ type: "image/png" }));
  } catch {
    return null;
  }
}
