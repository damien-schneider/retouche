/** As a clock counts it: 1:05, and 1:02:05 past an hour. */
export function duration(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const [hours, minutes] = [Math.floor(whole / 3600), Math.floor(whole / 60)];
  const last = String(whole % 60).padStart(2, "0");
  return hours === 0
    ? `${minutes}:${last}`
    : `${hours}:${String(minutes % 60).padStart(2, "0")}:${last}`;
}
