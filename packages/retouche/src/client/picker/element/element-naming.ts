import { useSyncExternalStore } from "react";

/** Which component an element comes from. Names can come late, so they can be followed. */
export interface ElementNaming {
  nameOf: (element: Element) => string | null;
  subscribe: (listener: () => void) => () => void;
}

/** For a production build, whose React names no component. */
export const UNNAMED: ElementNaming = {
  nameOf: () => null,
  subscribe: () => () => {},
};

export function useElementName(
  { nameOf, subscribe }: ElementNaming,
  element: Element | null
): string | null {
  return useSyncExternalStore(
    subscribe,
    () => element && nameOf(element),
    () => null
  );
}
