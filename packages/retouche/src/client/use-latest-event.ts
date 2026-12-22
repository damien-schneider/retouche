import { useInsertionEffect, useRef } from "react";

// React's own useEffectEvent only exists from 19.2, and the overlay runs on the app's React, 19.0 included.
// React Compiler gives the returned function one identity, so effects can depend on it.
export function useLatestEvent<Args extends unknown[]>(
  handler: (...args: Args) => void
): (...args: Args) => void {
  const latest = useRef(handler);
  useInsertionEffect(() => {
    latest.current = handler;
  });
  return (...args) => {
    latest.current(...args);
  };
}
