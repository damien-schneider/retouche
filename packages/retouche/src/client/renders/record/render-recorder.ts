import { type Fiber, type FiberRoot, instrument, isFiber } from "bippy";

import { entryOfInstance } from "../../fiber/instance-identity";
import {
  componentName,
  fiberOfNode,
  isComponentType,
  type ReactOwner,
} from "../../fiber/react-fiber";
import {
  type RenderInputs,
  type RenderReport,
  type RenderSnapshot,
  renderChangeOf,
} from "./render-changes";
import { renderedFibers } from "./rendered-fibers";

export interface RenderedComponent {
  count: number;
  fiber: Fiber;
  isOwnRender: boolean;
  name: string | null;
}

export interface ComponentRenders {
  count: number;
  fiber: Fiber;
  id: number;
  isLatest: boolean;
  name: string | null;
  places: number;
}

interface CountedComponent {
  count: number;
  fiber: Fiber;
  frame: number;
  id: number;
  name: string | null;
  places: number;
}

interface Tally {
  component: CountedComponent | null;
  count: number;
  fiber: Fiber;
  isOwnRender: boolean;
  report: RenderReport | null;
  snapshot: RenderSnapshot | null;
}

// The list keeps the components that rendered most recently, so a page that keeps making new ones cannot grow it forever.
export const MAX_LISTED_COMPONENTS = 500;
const FORWARD_REF_TAG = 11;

type FrameListener = (rendered: readonly RenderedComponent[]) => void;

const frameListeners = new Set<FrameListener>();
const reportListeners = new Set<() => void>();
const recorders = new Set<() => void>();
const definitions = new WeakMap<object, string>();
const renderedThisFrame = new Set<Tally>();
let tallies = new WeakMap<ReactOwner, Tally>();
let componentRenders = new Map<string, CountedComponent>();
let componentsShown: readonly ComponentRenders[] | null = null;
let componentIds = 0;
let framesFlushed = 0;
let stopInstrument: (() => void) | null = null;
let pendingFrame = 0;
let ownRenders = 0;
let seenRenders = 0;

function flushFrame(): void {
  pendingFrame = 0;
  framesFlushed += 1;
  componentsShown = null;
  const rendered = [...renderedThisFrame].map(
    ({ count, fiber, isOwnRender }) => ({
      count,
      fiber,
      isOwnRender,
      name: componentName(fiber),
    })
  );
  renderedThisFrame.clear();
  for (const listener of frameListeners) {
    listener(rendered);
  }
  for (const listener of reportListeners) {
    listener();
  }
}

function tallyOf(fiber: Fiber): Tally {
  return entryOfInstance(tallies, fiber, () => ({
    component: null,
    count: 0,
    fiber,
    isOwnRender: false,
    report: null,
    snapshot: null,
  }));
}

function inputsOf(fiber: Fiber): RenderInputs {
  return {
    contexts: fiber.dependencies?.firstContext ?? null,
    props: fiber.memoizedProps,
    state: fiber.memoizedState,
  };
}

// A component defined inside another's render is a new function each render: its name and code still tell it apart.
function definitionOf(fiber: Fiber): string {
  const type: unknown = fiber.type;
  // Recorded fibers always hold a function, or a forwardRef object around one.
  if (!isComponentType(type)) {
    return "";
  }
  let definition = definitions.get(type);
  if (definition === undefined) {
    const code = fiber.tag === FORWARD_REF_TAG ? type.render : type;
    definition = `${componentName(fiber)}\n${Function.prototype.toString.call(code)}`;
    definitions.set(type, definition);
  }
  return definition;
}

function dropStalestComponent(): void {
  let stalest: [string, CountedComponent] | null = null;
  for (const entry of componentRenders) {
    if (!stalest || entry[1].frame < stalest[1].frame) {
      stalest = entry;
    }
  }
  if (stalest) {
    componentRenders.delete(stalest[0]);
  }
}

function countedOf(fiber: Fiber): CountedComponent {
  const definition = definitionOf(fiber);
  const known = componentRenders.get(definition);
  if (known) {
    return known;
  }
  if (componentRenders.size >= MAX_LISTED_COMPONENTS) {
    dropStalestComponent();
  }
  const counted = {
    count: 0,
    fiber,
    frame: framesFlushed,
    id: (componentIds += 1),
    name: componentName(fiber),
    places: 0,
  };
  componentRenders.set(definition, counted);
  return counted;
}

function leavePlace(tally: Tally): void {
  if (tally.component) {
    tally.component.places -= 1;
    tally.component = null;
  }
}
function countComponent(fiber: Fiber, tally: Tally): void {
  const counted = countedOf(fiber);
  counted.count += 1;
  counted.fiber = fiber;
  counted.frame = framesFlushed;
  if (tally.component !== counted) {
    leavePlace(tally);
    counted.places += 1;
    tally.component = counted;
  }
}

function forgetUnmounted(_rendererId: number, fiber: Fiber): void {
  // A fiber that only bailed out since its last render was never seen, but its alternate was.
  const tally =
    tallies.get(fiber) ?? (fiber.alternate && tallies.get(fiber.alternate));
  if (tally) {
    leavePlace(tally);
    // A hidden tab runs no frame that would empty the set.
    renderedThisFrame.delete(tally);
  }
}

function record(fiber: Fiber): void {
  const tally = tallyOf(fiber);
  const isOwnRender =
    fiber.alternate !== null &&
    fiber.memoizedProps === fiber.alternate.memoizedProps;
  tally.isOwnRender =
    (renderedThisFrame.has(tally) && tally.isOwnRender) || isOwnRender;
  countComponent(fiber, tally);
  tally.count += 1;
  seenRenders += 1;
  tally.fiber = fiber;
  tally.report = null;
  tally.snapshot = {
    fiber,
    next: inputsOf(fiber),
    previous: fiber.alternate ? inputsOf(fiber.alternate) : null,
  };
  renderedThisFrame.add(tally);
}

function recordCommit(_rendererId: number, root: FiberRoot): void {
  if (ownRenders > 0) {
    return;
  }
  for (const fiber of renderedFibers(root.current)) {
    record(fiber);
  }
  if (renderedThisFrame.size > 0 && pendingFrame === 0) {
    pendingFrame = window.requestAnimationFrame(flushFrame);
  }
}

export function renderUnrecorded(render: () => void): void {
  ownRenders += 1;
  try {
    render();
  } finally {
    ownRenders -= 1;
  }
}

export function recordRenders(): () => void {
  const stop = (): void => {
    recorders.delete(stop);
    if (recorders.size > 0 || !stopInstrument) {
      return;
    }
    stopInstrument();
    stopInstrument = null;
    window.cancelAnimationFrame(pendingFrame);
    pendingFrame = 0;
    renderedThisFrame.clear();
    tallies = new WeakMap();
    componentRenders = new Map();
    componentsShown = null;
    seenRenders = 0;
  };
  recorders.add(stop);
  stopInstrument ??= instrument({
    onCommitFiberRoot: recordCommit,
    onCommitFiberUnmount: forgetUnmounted,
  });
  return stop;
}

export function onRenderFrame(listener: FrameListener): () => void {
  frameListeners.add(listener);
  return () => {
    frameListeners.delete(listener);
  };
}

export function onRenderReports(listener: () => void): () => void {
  reportListeners.add(listener);
  return () => {
    reportListeners.delete(listener);
  };
}

export function rendersSeen(): number {
  return seenRenders;
}

export function renderedComponentCount(): number {
  return componentRenders.size;
}

export function renderedComponents(): readonly ComponentRenders[] {
  componentsShown ??= [...componentRenders.values()]
    .map(({ frame, ...counted }) => ({
      ...counted,
      isLatest: frame === framesFlushed - 1,
    }))
    .toSorted((first, second) =>
      first.count === second.count
        ? first.id - second.id
        : second.count - first.count
    );
  return componentsShown;
}

export function renderReportOf(element: Element): RenderReport | null {
  const owner = fiberOfNode(element)?._debugOwner;
  if (!(stopInstrument && isFiber(owner))) {
    return null;
  }
  const tally = tallyOf(owner);
  tally.report ??= {
    count: tally.count,
    last: tally.snapshot ? renderChangeOf(tally.snapshot) : null,
  };
  return tally.report;
}
