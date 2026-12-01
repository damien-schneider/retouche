import type { Viewport } from "../../../surface/dock-geometry";

export const EDGE_ROUND = 96;
export const LUMP_COUNT = 7;

const fraction = (value: number) => value - Math.floor(value);
const seeded = (index: number, step: number, salt: number) =>
  fraction(Math.sin(index * step + salt) * 43_758.5453);

export function lumpsAt(
  { size, time }: { size: Viewport; time: number },
  pulse: number,
  into: Float32Array
): Float32Array {
  const radius = Math.min(EDGE_ROUND, size.width / 2, size.height / 2);
  const perimeter = 2 * (size.width + size.height) - (8 - 2 * Math.PI) * radius;
  for (let slot = 0; slot < LUMP_COUNT; slot++) {
    const spread = seeded(slot, 12.9898, 1.3);
    const pace = seeded(slot, 78.233, 4.1);
    const width = seeded(slot, 39.425, 2.7);
    const swing =
      (0.25 + 0.3 * pulse) *
      Math.sin(time * (1.1 + 1.2 * spread) * (1 + pulse) + slot * 2.4);
    into.set(
      [
        (perimeter * (slot + 0.35 * spread)) / LUMP_COUNT +
          time * (-22 + 44 * pace) * (1 + 2 * pulse),
        (perimeter / LUMP_COUNT) * (0.2 + 0.25 * width),
        (0.2 + 2.6 * pace) * (1 + swing),
      ],
      slot * 3
    );
  }
  return into;
}
