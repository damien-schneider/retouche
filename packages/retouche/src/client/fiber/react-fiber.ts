import {
  type Fiber,
  isFiber,
  type Props,
  type ServerComponentInfo,
} from "bippy";

import { WIDGET_MARKER } from "../shell/widget-events";

const MEMO_TYPE = Symbol.for("react.memo");
const FORWARD_REF_TYPE = Symbol.for("react.forward_ref");
const ELEMENT_TYPES: ReadonlySet<unknown> = new Set([
  Symbol.for("react.transitional.element"),
  Symbol.for("react.element"),
]);
const MAX_WRAPPER_DEPTH = 3;
const MAX_CLONE_DEPTH = 3;
const FIBER_KEY_PREFIXES = ["__reactFiber$", "__reactInternalInstance$"];
const CONTAINER_KEY_PREFIXES = ["__reactContainer$"];
const HOST_PORTAL_TAG = 4;
const MEMO_COMPONENT_TAG = 14;

export const COMPOSITE_TAGS: ReadonlySet<number> = new Set([0, 1, 11, 15]);

export interface ComponentInfo extends ServerComponentInfo {
  props?: unknown;
  stack?: unknown;
}

export type ReactOwner = Fiber | ComponentInfo;

export interface ComponentType {
  $$typeof?: unknown;
  displayName?: unknown;
  name?: unknown;
  render?: unknown;
  type?: unknown;
}

export function isRecord(value: unknown): value is object {
  return typeof value === "object" && value !== null;
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

export function isComponentType(value: unknown): value is ComponentType {
  return typeof value === "function" || isRecord(value);
}

export function isProps(value: unknown): value is Props {
  return isRecord(value);
}

export function typeName(type: ComponentType, depth = 0): string | null {
  if (depth > MAX_WRAPPER_DEPTH) {
    return null;
  }
  if (isString(type.displayName) && type.displayName !== "") {
    return type.displayName;
  }
  if (type.$$typeof === MEMO_TYPE) {
    return isComponentType(type.type) ? typeName(type.type, depth + 1) : null;
  }
  if (type.$$typeof === FORWARD_REF_TYPE) {
    return isComponentType(type.render)
      ? typeName(type.render, depth + 1)
      : null;
  }
  return isString(type.name) && type.name !== "" ? type.name : null;
}

// Around a forwardRef, a class or a custom compare, memo gets a fiber of its own: that one holds the written element, the component's own says memo created it.
export function writtenFiber(fiber: Fiber): Fiber {
  let written = fiber;
  while (written.return?.tag === MEMO_COMPONENT_TAG) {
    written = written.return;
  }
  return written;
}

export function debugOwnerOf(creation: ReactOwner): ReactOwner | null {
  return (
    (isFiber(creation) ? writtenFiber(creation)._debugOwner : creation.owner) ??
    null
  );
}

export function componentName(fiber: Fiber): string | null {
  const written = writtenFiber(fiber);
  const elementType: unknown = written.elementType;
  const type: unknown = written.type;
  const declared = isComponentType(elementType) ? typeName(elementType) : null;
  return declared ?? (isComponentType(type) ? typeName(type) : null);
}

export function ownerName(owner: ReactOwner | null | undefined): string | null {
  if (!owner) {
    return null;
  }
  if (isFiber(owner)) {
    return componentName(owner);
  }
  return owner.name === "" ? null : (owner.name ?? null);
}

export function isSameFiber(
  fiber: ReactOwner | null | undefined,
  other: ReactOwner | null | undefined
): boolean {
  return fiber === other || (isFiber(fiber) && fiber.alternate === other);
}

function ownFiber(node: Node, keyPrefixes: readonly string[]): Fiber | null {
  const key = Object.getOwnPropertyNames(node).find((name) =>
    keyPrefixes.some((prefix) => name.startsWith(prefix))
  );
  if (key === undefined) {
    return null;
  }
  const fiber: unknown = Object.getOwnPropertyDescriptor(node, key)?.value;
  return isFiber(fiber) ? fiber : null;
}

export function fiberOfNode(node: Node): Fiber | null {
  return ownFiber(node, FIBER_KEY_PREFIXES);
}

function currentOfRoot(hostRoot: Fiber): Fiber | null {
  const fiberRoot: unknown = hostRoot.stateNode;
  const hasCurrent = isRecord(fiberRoot) && "current" in fiberRoot;
  return hasCurrent && isFiber(fiberRoot.current) ? fiberRoot.current : null;
}

export function containerRootFiber(container: Node): Fiber | null {
  const hostRoot = ownFiber(container, CONTAINER_KEY_PREFIXES);
  return hostRoot ? currentOfRoot(hostRoot) : null;
}

export function rootFiberOf(fiber: Fiber): Fiber {
  let top = fiber;
  while (top.return) {
    top = top.return;
  }
  return currentOfRoot(top) ?? top;
}

export function findDescendant(
  fiber: Fiber,
  matches: (descendant: Fiber) => boolean
): Fiber | null {
  const pending: Fiber[] = fiber.child ? [fiber.child] : [];
  while (pending.length > 0) {
    const current = pending.pop();
    if (!current) {
      break;
    }
    if (matches(current)) {
      return current;
    }
    if (current.sibling) {
      pending.push(current.sibling);
    }
    if (current.child) {
      pending.push(current.child);
    }
  }
  return null;
}

export function firstHostNode(fiber: Fiber): Element | null {
  const host = findDescendant(
    fiber,
    (descendant) => descendant.stateNode instanceof Element
  );
  return host?.stateNode instanceof Element ? host.stateNode : null;
}

export function isOwnPortal(fiber: Fiber): boolean {
  const portal = fiber.stateNode;
  if (fiber.tag !== HOST_PORTAL_TAG || !isRecord(portal)) {
    return false;
  }
  return (
    "containerInfo" in portal &&
    portal.containerInfo instanceof ShadowRoot &&
    portal.containerInfo.host.hasAttribute(WIDGET_MARKER)
  );
}

export function hostElementsOf(fiber: Fiber): Element[] {
  const elements: Element[] = [];
  const pending: Fiber[] = fiber.child ? [fiber.child] : [];
  while (pending.length > 0) {
    const current = pending.pop();
    if (!current) {
      break;
    }
    if (current.sibling) {
      pending.push(current.sibling);
    }
    if (current.stateNode instanceof Element) {
      elements.push(current.stateNode);
    } else if (current.child && !isOwnPortal(current)) {
      pending.push(current.child);
    }
  }
  return elements;
}

export interface ElementFields {
  key: unknown;
  props: unknown;
  type: unknown;
}

interface PassedElement extends ElementFields {
  _owner: unknown;
  props: Props;
}

export function isElement(value: unknown): value is ElementFields {
  return (
    isRecord(value) &&
    !("then" in value && typeof value.then === "function") &&
    "$$typeof" in value &&
    ELEMENT_TYPES.has(value.$$typeof) &&
    "type" in value &&
    "key" in value &&
    "props" in value
  );
}

function isPassedElement(value: unknown): value is PassedElement {
  return isElement(value) && "_owner" in value && isProps(value.props);
}

function sameStyling(passed: Props, rendered: Props): boolean {
  if (passed.className !== rendered.className) {
    return false;
  }
  const passedStyle = passed.style;
  const renderedStyle = rendered.style;
  if (!isProps(passedStyle) || !isProps(renderedStyle)) {
    return passedStyle === renderedStyle;
  }
  const properties = Object.keys(passedStyle);
  return (
    properties.length === Object.keys(renderedStyle).length &&
    properties.every((property) =>
      Object.is(passedStyle[property], renderedStyle[property])
    )
  );
}

function passedOriginal(
  cloner: Fiber,
  clone: Fiber
): PassedElement | undefined {
  const props: unknown[] = isProps(cloner.memoizedProps)
    ? Object.values(cloner.memoizedProps)
    : [];
  return props
    .flat()
    .find(
      (value): value is PassedElement =>
        isPassedElement(value) &&
        value.type === clone.elementType &&
        isProps(clone.memoizedProps) &&
        sameStyling(value.props, clone.memoizedProps)
    );
}

// cloneElement with a ref makes the cloning library the owner; the styling is written by whoever wrote the element.
export function creatorOf(fiber: Fiber): ReactOwner | null {
  const written = writtenFiber(fiber);
  let creator = debugOwnerOf(written);
  for (let depth = 0; isFiber(creator) && depth < MAX_CLONE_DEPTH; depth++) {
    const original = passedOriginal(creator, written);
    if (!original) {
      return creator;
    }
    creator = isFiber(original._owner) ? original._owner : null;
  }
  return creator;
}

interface WrittenPlace {
  path: string;
  writer: Fiber;
}

export function writtenPlace(fiber: Fiber): WrittenPlace | null {
  const writer = creatorOf(fiber);
  if (!isFiber(writer)) {
    return null;
  }
  const path: string[] = [];
  for (
    let item: Fiber | null = fiber;
    item && !isSameFiber(item, writer);
    item = item.return
  ) {
    path.push(item.key === null ? String(item.index) : "*");
  }
  return { path: path.join("."), writer };
}
