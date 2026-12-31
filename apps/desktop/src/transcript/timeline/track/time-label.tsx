import { duration } from "../../../ui/duration";

interface TimeLabelProps {
  className: string;
  ms: number;
}

/** When something was heard or pointed at, on the first line of what it dates. */
export function TimeLabel({ className, ms }: TimeLabelProps) {
  return (
    <span
      className={`block text-right leading-5.5 font-medium tabular-nums ${className}`}
    >
      {duration(ms / 1000)}
    </span>
  );
}
