import { useEffect, useRef, useState } from "react";

import { useLatestEvent } from "../use-latest-event";
import { type AimKey, stepAim } from "./aim/element-walk";

const REST_MS = 100;

interface AimState {
  element: Element | null;
  isShown: boolean;
}

export interface Aim {
  aimAt: (element: Element | null) => void;
  aimed: Element | null;
  step: (key: AimKey, backwards: boolean) => void;
}

const UNAIMED: AimState = { element: null, isShown: false };

function pointedAt(current: AimState, element: Element | null): AimState {
  if (element === null) {
    return current.isShown ? { ...current, isShown: false } : current;
  }
  return current.isShown && current.element === element
    ? current
    : { element, isShown: true };
}

/** `onRest` is called with each element the aim stays on for a moment. */
export function useAim(onRest: (element: Element) => void): Aim {
  const [aim, setAim] = useState(UNAIMED);
  const cameFromRef = useRef<WeakMap<Element, Element>>(null);
  const aimed = aim.isShown ? aim.element : null;
  const rest = useLatestEvent(onRest);
  useEffect(() => {
    if (!aimed) {
      return;
    }
    const timer = window.setTimeout(() => {
      rest(aimed);
    }, REST_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [aimed, rest]);

  return {
    aimAt: (element) => {
      setAim((current) => pointedAt(current, element));
    },
    aimed,
    step: (key, backwards) => {
      const cameFrom = cameFromRef.current ?? new WeakMap<Element, Element>();
      cameFromRef.current = cameFrom;
      const next = stepAim({ backwards, cameFrom, from: aim.element, key });
      if (next) {
        next.scrollIntoView({ block: "nearest", inline: "nearest" });
        setAim({ element: next, isShown: true });
      }
    },
  };
}
