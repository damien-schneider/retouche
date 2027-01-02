import type { ReactNode } from "react";

/** Something to wait for, that can't tell how far it is. */
export function Busy({ children }: { children: ReactNode }) {
  return (
    <span className="flex items-center gap-2" role="status">
      <span
        aria-hidden
        className="border-fill-strong border-t-ink size-3 animate-spin rounded-full border-2 motion-reduce:animate-none"
      />
      {children}
    </span>
  );
}
