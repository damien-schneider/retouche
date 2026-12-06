import { useEffect, useState } from "react";

const NOW_EVERY_MS = 30_000;
const AGO = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
const AGO_STEPS: { size: number; unit: Intl.RelativeTimeFormatUnit }[] = [
  { size: 60, unit: "second" },
  { size: 60, unit: "minute" },
  { size: 24, unit: "hour" },
  { size: Number.POSITIVE_INFINITY, unit: "day" },
];
const DAY_MS = 86_400_000;
const NAMED_DAYS = 1;
const CLOCK = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
});
const DAY = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
});
const DAY_IN_YEAR = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric",
});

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

function midnightOf(date: Date): number {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  ).getTime();
}

function dayOf(at: Date, now: Date): string {
  const days = Math.round((midnightOf(now) - midnightOf(at)) / DAY_MS);
  if (days >= 0 && days <= NAMED_DAYS) {
    const word = AGO.format(-days, "day");
    return `${word.charAt(0).toLocaleUpperCase()}${word.slice(1)}`;
  }
  const format = at.getFullYear() === now.getFullYear() ? DAY : DAY_IN_YEAR;
  return format.format(at);
}

export function dayAndTime(at: number, now: number): string {
  const date = new Date(at);
  return `${dayOf(date, new Date(now))}, ${CLOCK.format(date)}`;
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
