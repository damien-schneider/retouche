// Ported from control-ui's thinking-level.
import {
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
  useId,
  useRef,
  useState,
} from "react";

export interface ThinkingLevel {
  label: string;
  value: string;
}

// How many plain cells the picked cell spans once it widens to fit its name.
const PICKED_GROW = 3.4;
// How far the pill leans toward a hovered level.
const LEAN_PX = 6;

const BRAIN_LOBES =
  "M7.3 3.2C7.3 2.4 6.6 1.9 5.8 2.1C5 1.8 4.1 2.3 4 3.2C2.9 3.4 2.3 4.4 2.6 5.4C1.7 6 1.5 7.3 2.1 8.1C1.5 9 1.8 10.3 2.8 10.7C2.9 11.8 3.8 12.6 4.9 12.5C5.4 13.4 6.5 13.8 7.3 13.2Z";
const BRAIN_TOP = 1.9;
const BRAIN_BOTTOM = 13.7;

function BrainLobes() {
  return (
    <>
      <path d={BRAIN_LOBES} />
      <path d={BRAIN_LOBES} transform="matrix(-1 0 0 1 16 0)" />
    </>
  );
}

export function levelDepth(
  levels: readonly ThinkingLevel[],
  value: string | undefined
): number {
  const stop = levels.findIndex((level) => level.value === value);
  if (stop === -1) {
    return 0;
  }
  return levels.length > 1 ? stop / (levels.length - 1) : 1;
}

function clipTop(depth: number): number {
  return (
    Math.round((BRAIN_BOTTOM - (BRAIN_BOTTOM - BRAIN_TOP) * depth) * 100) / 100
  );
}

export function ThinkingBrain({ depth }: { depth: number }) {
  const clipId = `dt-thinking-${useId().replaceAll(/[^\w-]/gu, "")}`;
  return (
    <svg
      aria-hidden="true"
      className="dt-thinking-brain"
      fill="currentColor"
      viewBox="0 0 16 16"
    >
      <clipPath id={clipId}>
        <rect height={16} width={16} y={clipTop(depth)} />
      </clipPath>
      <g opacity={0.35}>
        <BrainLobes />
      </g>
      <g clipPath={`url(#${clipId})`}>
        <BrainLobes />
      </g>
    </svg>
  );
}

function leanToward(hovered: number | undefined, shown: number): number {
  if (hovered === undefined || shown === -1 || hovered === shown) {
    return 0;
  }
  return hovered > shown ? LEAN_PX : -LEAN_PX;
}

// Where the pill's edge sits: the cells before it, in units of a plain cell, plus a lean.
function pillEdge(span: number, units: number, offset: number): string {
  return `calc(var(--dt-thinking-pad) + (100% - 2 * var(--dt-thinking-pad)) * ${span / units} + ${offset}px)`;
}

// The select around the ramp reads arrows and letters as moving through its models.
function keepFromList(event: KeyboardEvent): void {
  event.stopPropagation();
}

function nearestStop(
  cells: readonly (HTMLSpanElement | null)[],
  clientX: number
): number | undefined {
  let nearest: number | undefined;
  let nearestDistance = Number.POSITIVE_INFINITY;
  for (const [stop, cell] of cells.entries()) {
    if (cell !== null) {
      const { left, right } = cell.getBoundingClientRect();
      const distance = Math.max(left - clientX, clientX - right, 0);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = stop;
      }
    }
  }
  return nearest;
}

interface ShownLevel {
  commit: (stop: number | undefined) => void;
  drag: RefObject<number | undefined>;
  isForward: boolean;
  // A keyboard step: it moves and writes at once.
  jumpTo: (stop: number) => void;
  moveTo: (stop: number) => void;
  shown: number;
}

// The level on show: the one a drag sits on, else the picked one. A drag writes only where it ends.
function useShownLevel(
  levels: readonly ThinkingLevel[],
  value: string | undefined,
  onPick: (value: string) => void
): ShownLevel {
  const settled = levels.findIndex((level) => level.value === value);
  const [dragged, setDragged] = useState<number | undefined>();
  const [isForward, setIsForward] = useState(true);
  const drag = useRef<number | undefined>(undefined);
  const shown = dragged ?? settled;
  const commit = (stop: number | undefined) => {
    drag.current = undefined;
    setDragged(undefined);
    const level = stop === undefined ? undefined : levels[stop];
    if (level !== undefined && stop !== settled) {
      onPick(level.value);
    }
  };
  return {
    commit,
    drag,
    isForward,
    jumpTo(stop) {
      setIsForward(stop > shown);
      commit(stop);
    },
    moveTo(stop) {
      if (stop !== shown) {
        setIsForward(stop > shown);
      }
      drag.current = stop;
      setDragged(stop);
    },
    shown,
  };
}

function useRampPointer(
  level: ShownLevel,
  isInert: boolean,
  input: RefObject<HTMLInputElement | null>
) {
  const cells = useRef<(HTMLSpanElement | null)[]>([]);
  const [hovered, setHovered] = useState<number | undefined>();
  const end = () => {
    if (level.drag.current !== undefined) {
      level.commit(level.drag.current);
    }
  };
  const handlers = {
    onLostPointerCapture: end,
    onPointerCancel: end,
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      const stop = nearestStop(cells.current, event.clientX);
      if (isInert || event.button !== 0 || stop === undefined) {
        return;
      }
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      setHovered(undefined);
      input.current?.focus({ preventScroll: true });
      level.moveTo(stop);
    },
    onPointerLeave() {
      setHovered(undefined);
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      const stop = nearestStop(cells.current, event.clientX);
      if (isInert || stop === undefined) {
        return;
      }
      if (level.drag.current !== undefined) {
        level.moveTo(stop);
      } else if (event.pointerType === "mouse") {
        setHovered(stop);
      }
    },
    onPointerUp: end,
  };
  return { cells, handlers, lean: leanToward(hovered, level.shown) };
}

function RampPill({
  isForward,
  lastStop,
  lean,
  shown,
}: {
  isForward: boolean;
  lastStop: number;
  lean: number;
  shown: number;
}) {
  const units = lastStop + PICKED_GROW;
  return (
    <span
      aria-hidden="true"
      className="dt-thinking-pill"
      data-forward={isForward}
      style={{
        left: pillEdge(shown, units, Math.min(lean, 0)),
        right: pillEdge(lastStop - shown, units, -Math.max(lean, 0)),
      }}
    />
  );
}

function RampStops({
  cells,
  levels,
  shown,
}: {
  cells: RefObject<(HTMLSpanElement | null)[]>;
  levels: readonly ThinkingLevel[];
  shown: number;
}) {
  const lastStop = Math.max(levels.length - 1, 0);
  return levels.map((level, stop) => (
    <span
      aria-hidden="true"
      className="dt-thinking-stop"
      data-passed={shown !== -1 && stop < shown}
      data-picked={stop === shown}
      key={level.value}
      ref={(cell) => {
        cells.current[stop] = cell;
      }}
      style={{ flexGrow: stop === shown ? PICKED_GROW : 1 }}
      // Only the picked stop spells its name; a pointer resting on another one reads it here.
      title={level.label}
    >
      <ThinkingBrain depth={lastStop === 0 ? 1 : stop / lastStop} />
      <span className="dt-thinking-stop-label">{level.label}</span>
    </span>
  ));
}

function RampInput({
  inputRef,
  isInert,
  label,
  level,
  levels,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  isInert: boolean;
  label: string;
  level: ShownLevel;
  levels: readonly ThinkingLevel[];
}) {
  return (
    <input
      aria-label={label}
      aria-valuetext={levels[level.shown]?.label}
      className="dt-thinking-input"
      disabled={isInert}
      max={Math.max(levels.length - 1, 0)}
      min={0}
      onChange={(event) => {
        const stop = Number(event.target.value);
        if (level.drag.current === undefined) {
          level.jumpTo(stop);
        } else {
          level.moveTo(stop);
        }
      }}
      onKeyDown={keepFromList}
      ref={inputRef}
      step={1}
      type="range"
      value={Math.max(level.shown, 0)}
    />
  );
}

interface ThinkingRampProps {
  isDisabled: boolean;
  label: string;
  levels: readonly ThinkingLevel[];
  onPick: (value: string) => void;
  value: string | undefined;
}

// A hidden range input is the control for keyboards and assistive tech; pointers land on the cells.
export function ThinkingRamp({
  isDisabled,
  label,
  levels,
  onPick,
  value,
}: ThinkingRampProps) {
  const input = useRef<HTMLInputElement>(null);
  const isInert = isDisabled || levels.length === 0;
  const level = useShownLevel(levels, value, onPick);
  const { cells, handlers, lean } = useRampPointer(level, isInert, input);
  const { isForward, shown } = level;
  return (
    <div aria-disabled={isInert} className="dt-thinking">
      <div className="dt-thinking-track" {...handlers}>
        {shown !== -1 && (
          <RampPill
            isForward={isForward}
            lastStop={Math.max(levels.length - 1, 0)}
            lean={lean}
            shown={shown}
          />
        )}
        <RampStops cells={cells} levels={levels} shown={shown} />
        <RampInput
          inputRef={input}
          isInert={isInert}
          label={label}
          level={level}
          levels={levels}
        />
      </div>
    </div>
  );
}
