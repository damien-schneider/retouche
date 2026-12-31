const FLOOR_DB = -60;
const RANGE_DB = 50;
const ATTACK = 0.6;
const RELEASE = 0.08;
const FRAME_MS = 1000 / 60;

function loudness(rms: number): number {
  const decibels = 20 * Math.log10(Math.max(rms, 1e-6));
  return Math.min(1, Math.max(0, (decibels - FLOOR_DB) / RANGE_DB));
}

/** Gives the level to show, from 0 to 1, for the root mean square of the voice now: it rises at once and falls slowly. */
export function levelFollower(): (rms: number) => number {
  let level = 0;
  let readAt = Date.now();
  return (rms) => {
    const target = loudness(rms);
    const now = Date.now();
    const rate = target > level ? ATTACK : RELEASE;
    level += (target - level) * (1 - (1 - rate) ** ((now - readAt) / FRAME_MS));
    readAt = now;
    return level;
  };
}
