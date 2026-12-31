import { dayName, timeName, useToday } from "../history/days";

/** Everything after it was recorded later than what is above. */
export function ResumedLine({ at }: { at: number }) {
  const today = useToday();
  return (
    <p className="row text-small text-soft mt-12 pl-31 font-medium tabular-nums">
      {dayName(at, today)}, {timeName(at)}
    </p>
  );
}
