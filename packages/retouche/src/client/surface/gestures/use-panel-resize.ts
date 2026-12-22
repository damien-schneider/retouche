import {
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
  useRef,
} from "react";

import { clampPanelWidth, PANEL_WIDTH } from "../dock-geometry";
import type { Dock } from "../use-dock";

export interface ResizeProps {
  "aria-keyshortcuts": string;
  onDoubleClick: () => void;
  onKeyDown: (event: KeyboardEvent) => void;
  onLostPointerCapture: () => void;
  onPointerDown: (event: PointerEvent) => void;
  onPointerMove: (event: PointerEvent) => void;
  onPointerUp: () => void;
}

const KEY_STEP = 24;
const KEY_DIRECTIONS = new Map([
  ["ArrowLeft", -1],
  ["ArrowRight", 1],
]);
const RESIZE_KEYS = [...KEY_DIRECTIONS.keys()].join(" ");

interface ResizeDrag {
  /** Null until the pointer moves: a press alone keeps the stored width, which a narrow window can show smaller. */
  dragged: number | null;
  pointerX: number;
  width: number;
}

function startResize(surface: HTMLElement, event: PointerEvent): ResizeDrag {
  event.currentTarget.setPointerCapture(event.pointerId);
  surface.dataset.resizing = "true";
  const { width } = surface.getBoundingClientRect();
  return { dragged: null, pointerX: event.clientX, width };
}

function draggedWidth(drag: ResizeDrag, travel: number): number | null {
  return travel === 0 && drag.dragged === null
    ? null
    : clampPanelWidth(drag.width + travel);
}

export function usePanelResize(options: {
  dock: Dock;
  surfaceRef: RefObject<HTMLDivElement | null>;
}): ResizeProps {
  const { dock, surfaceRef } = options;
  const drag = useRef<ResizeDrag | null>(null);
  const outward = dock.side === "right" ? -1 : 1;

  const release = () => {
    const surface = surfaceRef.current;
    const released = drag.current;
    drag.current = null;
    if (!(surface && released)) {
      return;
    }
    delete surface.dataset.resizing;
    if (released.dragged !== null) {
      dock.resizeTo(released.dragged);
    }
  };

  return {
    "aria-keyshortcuts": RESIZE_KEYS,
    onDoubleClick: () => {
      dock.resizeTo(PANEL_WIDTH.default);
    },
    onKeyDown: (event) => {
      const direction = KEY_DIRECTIONS.get(event.key);
      if (direction !== undefined) {
        event.preventDefault();
        dock.resizeTo(dock.width + direction * outward * KEY_STEP);
      }
    },
    onLostPointerCapture: release,
    onPointerDown: (event) => {
      const surface = surfaceRef.current;
      if (surface && event.button === 0) {
        drag.current = startResize(surface, event);
      }
    },
    onPointerMove: (event) => {
      if (!drag.current) {
        return;
      }
      const travel = (event.clientX - drag.current.pointerX) * outward;
      drag.current.dragged = draggedWidth(drag.current, travel);
      dock.previewWidth(drag.current.dragged ?? dock.width);
    },
    onPointerUp: release,
  };
}
