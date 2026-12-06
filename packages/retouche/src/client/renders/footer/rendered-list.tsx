import type { Fiber } from "bippy";
import { useState, useSyncExternalStore } from "react";

import {
  findDescendant,
  hostElementsOf,
  isSameFiber,
} from "../../fiber/react-fiber";
import {
  type ComponentRenders,
  onRenderReports,
  renderedComponents,
} from "../record/render-recorder";

export const RENDER_COUNT = new Intl.NumberFormat("en", {
  notation: "compact",
});
const COARSE_POINTER = "(pointer: coarse)";
const ROWS_IN_VIEW = 8;
const OVERSCAN = 4;

interface RowWindow {
  first: number;
  last: number;
}

interface PlacedComponent {
  element: Element;
  fiber: Fiber;
}

// The rows of a folded list stay as they were for the fold, and none are computed while folded.
function ignoreReports(): () => void {
  return () => {};
}

function windowAt(
  scrollTop: number,
  total: number,
  rowHeight: number
): RowWindow {
  const top = Math.min(
    Math.floor(scrollTop / rowHeight),
    Math.max(total - ROWS_IN_VIEW, 0)
  );
  return {
    first: Math.max(top - OVERSCAN, 0),
    last: Math.min(top + ROWS_IN_VIEW + OVERSCAN, total),
  };
}

function placedOf(fiber: Fiber): PlacedComponent | null {
  // The fiber kept from the component's last render goes stale once a later commit passes through it without rendering it.
  for (const instance of [fiber, fiber.alternate]) {
    const element =
      instance && hostElementsOf(instance).find((node) => node.isConnected);
    if (instance && element) {
      return { element, fiber: instance };
    }
  }
  return null;
}

function elementWrittenBy(fiber: Fiber): Element | null {
  const host = findDescendant(
    fiber,
    ({ _debugOwner, stateNode }) =>
      stateNode instanceof Element &&
      stateNode.isConnected &&
      isSameFiber(_debugOwner, fiber)
  );
  return host?.stateNode instanceof Element ? host.stateNode : null;
}

function RenderedRow({
  component,
  onInspect,
}: {
  component: ComponentRenders;
  onInspect: (element: Element) => void;
}) {
  const placed = placedOf(component.fiber);
  return (
    <button
      className="dt-rendered-row"
      disabled={placed === null}
      onClick={() => {
        if (placed) {
          onInspect(elementWrittenBy(placed.fiber) ?? placed.element);
        }
      }}
      type="button"
    >
      <span className="dt-rendered-name">{component.name ?? "Anonymous"}</span>
      {placed === null && (
        <span className="dt-rendered-note">not on the page</span>
      )}
      {placed !== null && component.places > 1 && (
        <span className="dt-rendered-note">{component.places} places</span>
      )}
      <span
        className="dt-rendered-count"
        data-latest={component.isLatest}
        key={component.count}
      >
        ×{RENDER_COUNT.format(component.count)}
      </span>
    </button>
  );
}

function RenderedRows({
  components,
  onInspect,
  rowHeight,
}: {
  components: readonly ComponentRenders[];
  onInspect: (element: Element) => void;
  rowHeight: number;
}) {
  const [scrollTop, setScrollTop] = useState(0);
  const { first, last } = windowAt(scrollTop, components.length, rowHeight);
  return (
    <ul
      aria-label="Components that rendered"
      className="dt-rendered"
      onScroll={(event) => {
        setScrollTop(event.currentTarget.scrollTop);
      }}
      style={{
        gridTemplateRows: `repeat(${components.length}, ${rowHeight}px)`,
      }}
    >
      {components.slice(first, last).map((component, index) => (
        <li
          aria-posinset={first + index + 1}
          aria-setsize={components.length}
          key={component.id}
          style={{ gridRow: first + index + 1 }}
        >
          <RenderedRow component={component} onInspect={onInspect} />
        </li>
      ))}
    </ul>
  );
}

export function RenderedList({
  id,
  isShown,
  onInspect,
}: {
  id: string;
  isShown: boolean;
  onInspect: (element: Element) => void;
}) {
  const components = useSyncExternalStore(
    isShown ? onRenderReports : ignoreReports,
    renderedComponents
  );
  const rowHeight = matchMedia(COARSE_POINTER).matches ? 44 : 28;
  const rowsInView = Math.min(Math.max(components.length, 1), ROWS_IN_VIEW);
  return (
    <div
      className="dt-rendered-reveal"
      data-shown={isShown}
      id={id}
      inert={!isShown}
      style={{ maxHeight: isShown ? rowsInView * rowHeight : 0 }}
    >
      {components.length === 0 ? (
        <p className="dt-rendered-empty" style={{ height: rowHeight }}>
          Nothing has rendered since the switch went on.
        </p>
      ) : (
        <RenderedRows
          components={components}
          onInspect={onInspect}
          rowHeight={rowHeight}
        />
      )}
    </div>
  );
}
