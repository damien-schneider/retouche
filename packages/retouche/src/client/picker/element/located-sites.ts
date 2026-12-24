import type { CodeFile } from "../../code/mapped/mapped-source";
import { fiberOfNode, ownerName } from "../../fiber/react-fiber";
import { type ElementNaming, useElementName } from "./element-naming";

export interface SiteLocation {
  file: CodeFile | null;
  line: number | null;
  path: string;
}

export interface ElementSites {
  callSite: SiteLocation | null;
  component: SiteLocation | null;
  componentName: string | null;
}

const located = new WeakMap<Element, ElementSites>();
const listeners = new Set<() => void>();

/** Null in a production build, whose React names no component. */
export function componentOf(element: Element): string | null {
  const sites = located.get(element);
  return sites
    ? sites.componentName
    : ownerName(fiberOfNode(element)?._debugOwner);
}

export function storeSites(element: Element, sites: ElementSites): void {
  located.set(element, sites);
  for (const listener of listeners) {
    listener();
  }
}

export function locatedSites(element: Element): ElementSites | null {
  return located.get(element) ?? null;
}

export function onSitesLocated(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const COMPONENT_NAMING: ElementNaming = {
  nameOf: componentOf,
  subscribe: onSitesLocated,
};

export function useComponentName(element: Element | null): string | null {
  return useElementName(COMPONENT_NAMING, element);
}
