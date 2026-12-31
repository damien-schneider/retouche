import { useEffect, useState } from "react";

const DAY = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "long",
  weekday: "long",
});
const RELATIVE = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const TIME = new Intl.DateTimeFormat(undefined, { timeStyle: "short" });

export function timeName(time: number): string {
  return TIME.format(time);
}

function midnightBefore(time: number): Date {
  const day = new Date(time);
  day.setHours(0, 0, 0, 0);
  return day;
}

function daysAfter(day: Date, count: number): Date {
  const other = new Date(day);
  other.setDate(day.getDate() + count);
  return other;
}

/** Today and Yesterday, then the date. `today` is any moment of the day. */
export function dayName(time: number, today: number): string {
  const day = midnightBefore(time).getTime();
  const start = midnightBefore(today);
  if (day === start.getTime()) {
    return capitalized(RELATIVE.format(0, "day"));
  }
  return day === daysAfter(start, -1).getTime()
    ? capitalized(RELATIVE.format(-1, "day"))
    : capitalized(DAY.format(time));
}

function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Changes at midnight, so that Today never becomes a lie. */
export function useToday(): number {
  const [today, setToday] = useState(() =>
    midnightBefore(Date.now()).getTime()
  );

  useEffect(() => {
    function look(): void {
      setToday(midnightBefore(Date.now()).getTime());
    }
    const untilTomorrow = daysAfter(new Date(today), 1).getTime() - Date.now();
    const timer = setTimeout(look, Math.max(0, untilTomorrow));
    // A timer sleeps with the computer.
    window.addEventListener("focus", look);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", look);
    };
  }, [today]);

  return today;
}
