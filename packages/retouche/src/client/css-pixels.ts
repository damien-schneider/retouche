// A length as the browser computed it, "12px". What is not a length, "auto" or "normal", counts as none.
export function cssPixels(value: string): number {
  const pixels = Number.parseFloat(value);
  return Number.isNaN(pixels) ? 0 : pixels;
}
