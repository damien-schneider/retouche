export const USUAL_WIDTH = 220;
export const SMALLEST_WIDTH = 180;
/** What is read keeps the larger part of the window. */
const LARGEST_SHARE = 0.45;

export function largestWidth(pageWidth: number): number {
  return Math.round(pageWidth * LARGEST_SHARE);
}

export function allowedWidth(wanted: number, pageWidth: number): number {
  return Math.min(
    Math.max(Math.round(wanted), SMALLEST_WIDTH),
    largestWidth(pageWidth)
  );
}
