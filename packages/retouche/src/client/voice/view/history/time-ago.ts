import { useEffect, useState } from "react";

const NOW_EVERY_MS = 30_000;
const AGO = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
const AGO_STEPS: { size: number; unit: Intl.RelativeTimeFormatUnit }[] = [
  { size: 60, unit: "second" },
  { size: 60, unit: "minute" },
  { size: 24, unit: "hour" },
  { size: Number.POSITIVE_INFINITY, unit: "day" },
];

export function timeAgo(at: number, now: number): string {
  let amount = Math.min(0, Math.round((at - now) / 1000));
  for (const { size, unit } of AGO_STEPS) {
    if (Math.abs(amount) < size) {
      return AGO.format(unit === "second" ? 0 : amount, unit);
    }
    amount = Math.round(amount / size);
  }
  return "";
}

export function useNow(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, NOW_EVERY_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, []);
  return now;
}
