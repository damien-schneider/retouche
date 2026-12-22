import { type Dispatch, type SetStateAction, useEffect, useState } from "react";

/** A state that clears itself. Each new object restarts the wait, so set a fresh one per event. */
export function useBriefState<Value extends object>(
  ms: number
): [Value | null, Dispatch<SetStateAction<Value | null>>] {
  const [value, setValue] = useState<Value | null>(null);
  useEffect(() => {
    if (value === null) {
      return;
    }
    const timer = window.setTimeout(() => {
      setValue(null);
    }, ms);
    return () => {
      window.clearTimeout(timer);
    };
  }, [ms, value]);
  return [value, setValue];
}
