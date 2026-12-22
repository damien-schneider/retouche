import {
  type Fiber,
  getLatestFiber,
  getRenderer,
  type Props,
  type ReactRenderer,
} from "bippy";
import { flushSync } from "react-dom";

import { WATCHED_GROUPS, type WatchedGroup } from "../../../rules/class-groups";
import { renderUnrecorded } from "../../renders/record/render-recorder";
import { firstHostNode, isProps } from "../react-fiber";
import type { OverrideInstance } from "../scan-overrides";
import { type PropsSwap, swapProps } from "./stripped-props";

export const COMPUTED_PROPERTY: Record<WatchedGroup, string> = {
  "font-family": "font-family",
  "font-size": "font-size",
  "font-smoothing": "-webkit-font-smoothing",
  "font-style": "font-style",
  "font-variant-numeric": "font-variant-numeric",
  "font-weight": "font-weight",
  "letter-spacing": "letter-spacing",
  "line-height": "line-height",
  "text-color": "color",
  "text-decoration": "text-decoration-line",
  "text-transform": "text-transform",
};

export interface ComputedReading {
  after: string;
  before: string | null;
  group: WatchedGroup;
  property: string;
}

export interface OverrideMeasurement {
  afterClasses: string[];
  beforeClasses: string[] | null;
  readings: ComputedReading[];
}

function onlyRenderer(): ReactRenderer | null {
  const renderers = window.__REACT_DEVTOOLS_GLOBAL_HOOK__?.renderers;
  const [renderer = null] = renderers?.values() ?? [];
  return renderers?.size === 1 ? renderer : null;
}

// A page can run several copies of React, and only the one that drew the fiber can render it.
// Which one is unknown until its root commits under our watch, unless there is only one.
function propsRenderer(fiber: Fiber): ReactRenderer | null {
  const renderer = getRenderer(fiber) ?? onlyRenderer();
  return renderer?.overrideProps ? renderer : null;
}

function clientFiber(instance: OverrideInstance): Fiber | null {
  return instance.origin.kind === "client" ? instance.origin.fiber : null;
}

export function canStripOverride(instance: OverrideInstance): boolean {
  const fiber = clientFiber(instance);
  return fiber !== null && propsRenderer(getLatestFiber(fiber)) !== null;
}

function propsSwap(instance: OverrideInstance, fiber: Fiber): PropsSwap {
  const latest = getLatestFiber(fiber).memoizedProps;
  // React detaches an unmounted fiber with null props, whatever bippy's type says.
  return swapProps(isProps(latest) ? latest : {}, instance.overrides);
}

interface PropsPatch {
  fiber: Fiber;
  props: Props;
}

interface StrippableInstance {
  fiber: Fiber;
  instance: OverrideInstance;
}

// Each overrideProps call copies memoizedProps: two calls in one flush drop the first.
function applyProps(patches: PropsPatch[]): void {
  renderUnrecorded(() => {
    flushSync(() => {
      for (const { fiber, props } of patches) {
        const latest = getLatestFiber(fiber);
        propsRenderer(latest)?.overrideProps?.(latest, [], props);
      }
    });
  });
}

function stillHas({ fiber, props }: PropsPatch): boolean {
  const { memoizedProps, pendingProps } = getLatestFiber(fiber);
  // A hidden Activity renders the new props later.
  return memoizedProps === props || pendingProps === props;
}

function stripAll(strippable: StrippableInstance[]): () => void {
  const swaps = strippable.map(({ fiber, instance }) => {
    const { original, stripped } = propsSwap(instance, fiber);
    const { memoizedProps } = getLatestFiber(fiber);
    return { fiber, original, props: { ...memoizedProps, ...stripped } };
  });
  applyProps(swaps);
  return () => {
    // Once the app has rendered the component again, its new props are the right ones.
    applyProps(
      swaps.filter(stillHas).map(({ fiber, original, props }) => ({
        fiber,
        props: { ...props, ...original },
      }))
    );
  };
}

export function stripOverride(instance: OverrideInstance): () => void {
  const fiber = clientFiber(instance);
  return fiber && canStripOverride(instance)
    ? stripAll([{ fiber, instance }])
    : () => {};
}

function hostNode(instance: OverrideInstance): Element | null {
  const fiber = clientFiber(instance);
  return (fiber && firstHostNode(getLatestFiber(fiber))) ?? instance.node;
}

function hasAncestorIn(fiber: Fiber, fibers: Set<Fiber>): boolean {
  for (
    let parent = getLatestFiber(fiber).return;
    parent;
    parent = parent.return
  ) {
    if (fibers.has(parent)) {
      return true;
    }
  }
  return false;
}

function outermost(strippable: StrippableInstance[]): StrippableInstance[] {
  const fibers = new Set(
    strippable.flatMap(({ fiber }) =>
      fiber.alternate ? [fiber, fiber.alternate] : [fiber]
    )
  );
  return strippable.filter(({ fiber }) => !hasAncestorIn(fiber, fibers));
}

function classesWithout(
  layer: StrippableInstance[]
): [OverrideInstance, string[]][] {
  const restore = stripAll(layer);
  try {
    return layer.map(({ instance }) => [
      instance,
      [...(hostNode(instance)?.classList ?? [])],
    ]);
  } finally {
    restore();
  }
}

export function measureBeforeClasses(
  instances: OverrideInstance[]
): Map<OverrideInstance, string[] | null> {
  const before = new Map<OverrideInstance, string[] | null>(
    instances.map((instance) => [instance, null] as const)
  );
  let pending = instances.flatMap((instance) => {
    const fiber = clientFiber(instance);
    return fiber && canStripOverride(instance) ? [{ fiber, instance }] : [];
  });
  while (pending.length > 0) {
    const layer = outermost(pending);
    for (const [instance, classes] of classesWithout(layer)) {
      before.set(instance, classes);
    }
    pending = pending.filter((entry) => !layer.includes(entry));
  }
  return before;
}

interface HostReading {
  classes: string[];
  values: string[];
}

function readHost(
  instance: OverrideInstance,
  groups: WatchedGroup[]
): HostReading {
  const node = hostNode(instance);
  const computed = node ? getComputedStyle(node) : null;
  return {
    classes: node ? [...node.classList] : [],
    values: groups.map(
      (group) => computed?.getPropertyValue(COMPUTED_PROPERTY[group]) ?? ""
    ),
  };
}

export function measureOverride(
  instance: OverrideInstance
): OverrideMeasurement {
  const groups = WATCHED_GROUPS.filter((group) =>
    instance.overrides.some((override) => override.groups.includes(group))
  );
  const after = readHost(instance, groups);
  let before: HostReading | null = null;
  if (canStripOverride(instance)) {
    const restore = stripOverride(instance);
    try {
      before = readHost(instance, groups);
    } finally {
      restore();
    }
  }
  return {
    afterClasses: after.classes,
    beforeClasses: before?.classes ?? null,
    readings: groups.map((group, index) => ({
      after: after.values[index] ?? "",
      before: before?.values[index] ?? null,
      group,
      property: COMPUTED_PROPERTY[group],
    })),
  };
}
