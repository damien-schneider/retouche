type Triple = [number, number, number];

export interface WaveTones {
  isDark: boolean;
  red: Triple;
}

export interface WavePalette {
  ahead: Triple;
  behind: Triple;
  core: Triple;
  coreRgb: Triple;
  stops: number[];
}

const DARK_CORE: Triple = [1, 0.94, 0.93];
const WHITE: Triple = [1, 1, 1];

const toLinear = (channel: number) =>
  channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;

function oklabOf(rgb: Triple): Triple {
  const [red, green, blue] = rgb.map(toLinear);
  if (red === undefined || green === undefined || blue === undefined) {
    return [0, 0, 0];
  }
  const l = Math.cbrt(
    0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue
  );
  const m = Math.cbrt(
    0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue
  );
  const s = Math.cbrt(
    0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue
  );
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

const mixed = (from: Triple, to: Triple, amount: number): Triple => [
  from[0] + (to[0] - from[0]) * amount,
  from[1] + (to[1] - from[1]) * amount,
  from[2] + (to[2] - from[2]) * amount,
];

function turned([lightness, a, b]: Triple, degrees: number): Triple {
  const angle = (degrees * Math.PI) / 180;
  return [
    lightness,
    a * Math.cos(angle) - b * Math.sin(angle),
    a * Math.sin(angle) + b * Math.cos(angle),
  ];
}

export function paletteOf({ isDark, red }: WaveTones): WavePalette {
  const base = oklabOf(red);
  const coreRgb = isDark ? DARK_CORE : red;
  const core = oklabOf(coreRgb);
  const deep: Triple = [base[0] * 0.62, base[1] * 0.9, base[2] * 0.9];
  const sheen: Triple = [base[0] * 1.04, base[1] * 0.92, base[2] + 0.05];
  const rose = turned([base[0] * 1.04, base[1], base[2]], -22);
  if (isDark) {
    const coral: Triple = [base[0] * 1.08, base[1] * 0.9, base[2] + 0.06];
    return {
      ahead: mixed(base, oklabOf(WHITE), 0.45),
      behind: base,
      core,
      coreRgb,
      stops: [base, coral, mixed(base, core, 0.4), rose].flat(),
    };
  }
  return {
    ahead: sheen,
    behind: mixed(deep, base, 0.5),
    core,
    coreRgb,
    stops: [deep, base, sheen, rose].flat(),
  };
}

const WARM_WHITE: Triple = [1, 0.96, 0.92];

export function glowPaletteOf(
  accent: Triple
): Pick<WavePalette, "core" | "stops"> {
  const base = oklabOf(accent);
  const amber = turned([base[0] * 1.12, base[1] * 0.85, base[2]], 22);
  const rose = turned([base[0] * 1.02, base[1], base[2]], -37);
  return {
    core: oklabOf(WARM_WHITE),
    stops: [amber, base, rose, base].flat(),
  };
}
