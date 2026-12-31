import type { KeyboardEvent, PointerEvent } from "react";

import {
  allowedWidth,
  largestWidth,
  SMALLEST_WIDTH,
  USUAL_WIDTH,
} from "./list-width";

const STEPS = new Map([
  ["ArrowLeft", -16],
  ["ArrowRight", 16],
]);

interface ListDividerProps {
  onResize: (width: number) => void;
  width: number;
}

/** Between the recordings and what is read. A double click, or Enter, gives the usual width back. */
export function ListDivider({ onResize, width }: ListDividerProps) {
  function followPointer(event: PointerEvent<HTMLElement>): void {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      onResize(allowedWidth(event.clientX, window.innerWidth));
    }
  }

  function resetWidth(): void {
    onResize(USUAL_WIDTH);
  }

  function resizeWithKeys(event: KeyboardEvent): void {
    if (event.key === "Enter") {
      resetWidth();
    }
    const step = STEPS.get(event.key);
    if (step !== undefined) {
      event.preventDefault();
      onResize(allowedWidth(width + step, window.innerWidth));
    }
  }

  return (
    <div
      aria-label="Width of the list"
      aria-orientation="vertical"
      aria-valuemax={largestWidth(window.innerWidth)}
      aria-valuemin={SMALLEST_WIDTH}
      aria-valuenow={width}
      className="after:bg-line hover:after:bg-soft active:after:bg-soft absolute inset-y-0 -left-1 z-10 w-2 cursor-col-resize touch-none outline-none after:absolute after:inset-y-0 after:left-1 after:w-px after:transition-colors focus-visible:after:w-0.5 focus-visible:after:bg-[AccentColor]"
      onDoubleClick={resetWidth}
      onKeyDown={resizeWithKeys}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={followPointer}
      role="separator"
      tabIndex={0}
    />
  );
}
