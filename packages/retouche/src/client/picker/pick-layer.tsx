import { type RefObject, useEffect, useRef } from "react";

import { ElementOutline } from "../dots/element-outline";
import { type AreaDrag, createAreaDrag } from "./aim/area-drag";
import { isAimKey, pageElementAt } from "./aim/element-walk";
import { isTextField } from "./aim/keyboard";
import { type ElementNaming, useElementName } from "./element/element-naming";
import { type AreaPan, panThrough, scrollThrough } from "./scroll-through";
import { type Aim, useAim } from "./use-aim";

/** What picking an element does, for whoever puts the layer over the page. */
export interface Picking {
  /** Tried before the layer's own keys. True when it used the key. */
  handleKey?: (event: KeyboardEvent, aimed: Element | null) => boolean;
  /** What a pick with Shift does. Without it, Shift changes nothing. */
  inspect?: (element: Element) => void;
  naming: ElementNaming;
  /** The element whose note is open, or null. */
  noted: Element | null;
  onRest?: (element: Element) => void;
  pick: (element: Element) => void;
  pickNothing: () => void;
}

interface PickSession {
  areaDrag: AreaDrag;
  pan: AreaPan;
  pointer: { clientX: number; clientY: number } | null;
}

interface Pick {
  aim: Aim;
  picking: Picking;
  session: PickSession;
}

function pickOrInspect(
  { inspect, pick }: Picking,
  element: Element,
  { shiftKey }: { shiftKey: boolean }
): void {
  if (shiftKey && inspect !== undefined) {
    inspect(element);
  } else {
    pick(element);
  }
}

function onAimKey(event: KeyboardEvent, { aim, picking, session }: Pick): void {
  const { aimed } = aim;
  const hasModifier = event.altKey || event.ctrlKey || event.metaKey;
  if (event.isComposing) {
    return;
  }
  if (picking.handleKey?.(event, aimed) === true) {
    event.preventDefault();
    return;
  }
  if (hasModifier) {
    return;
  }
  if (aimed && event.key === "Enter") {
    pickOrInspect(picking, aimed, event);
  } else if (isAimKey(event.key)) {
    session.pointer = null;
    aim.step(event.key, event.shiftKey);
  } else {
    return;
  }
  event.preventDefault();
}

type Listen = <Type extends keyof HTMLElementEventMap>(
  type: Type,
  listener: (event: HTMLElementEventMap[Type]) => void
) => void;

function pickElement(
  { aim, picking }: Pick,
  element: Element,
  event: MouseEvent
): void {
  aim.aimAt(element);
  pickOrInspect(picking, element, event);
}

function aimByPointer(on: Listen, pick: Pick): void {
  const { aim, session } = pick;
  const { areaDrag } = session;
  on("pointerdown", (event) => {
    areaDrag.press(event);
    aim.aimAt(pageElementAt(event));
  });
  on("pointermove", (event) => {
    const dragged = areaDrag.move(event);
    const { clientX, clientY } = event;
    session.pointer = dragged ? null : { clientX, clientY };
    aim.aimAt(dragged ? dragged.match : pageElementAt(event));
  });
  on("pointerup", (event) => {
    const dropped = areaDrag.release()?.match;
    if (dropped) {
      pickElement(pick, dropped, event);
    }
  });
  on("pointercancel", () => {
    areaDrag.release();
  });
  on("pointerleave", (event) => {
    if (event.pointerType === "mouse") {
      session.pointer = null;
      aim.aimAt(null);
    }
  });
}

function listenOnLayer(layer: HTMLElement, pick: Pick): () => void {
  const { aim, picking, session } = pick;
  const listening = new AbortController();
  const { signal } = listening;
  const on: Listen = (type, listener) => {
    layer.addEventListener(type, listener, { signal });
  };
  aimByPointer(on, pick);
  on("wheel", scrollThrough);
  panThrough(layer, { pan: session.pan, signal });
  on("click", (event) => {
    if (session.areaDrag.claimClick()) {
      return;
    }
    const element = pageElementAt(event);
    if (element) {
      pickElement(pick, element, event);
    } else {
      picking.pickNothing();
    }
  });
  on("keydown", (event) => {
    onAimKey(event, pick);
  });
  const followPointer = () => {
    if (session.pointer) {
      aim.aimAt(pageElementAt(session.pointer));
    }
  };
  window.addEventListener("scroll", followPointer, {
    capture: true,
    passive: true,
    signal,
  });
  return () => {
    listening.abort();
  };
}

function reclaimFocus(layer: HTMLElement, { noted }: Picking): () => void {
  const root = layer.getRootNode();
  const reclaim = ({ target }: Event) => {
    const isChrome = target !== layer && !isTextField(target);
    if (noted === null && isChrome) {
      layer.focus({ preventScroll: true });
    }
  };
  root.addEventListener("focusin", reclaim);
  return () => {
    root.removeEventListener("focusin", reclaim);
  };
}

interface PickRefs {
  layerRef: RefObject<HTMLDivElement | null>;
  marqueeRef: RefObject<HTMLDivElement | null>;
}

function usePickEvents(picking: Picking, aim: Aim): PickRefs {
  const layerRef = useRef<HTMLDivElement>(null);
  const marqueeRef = useRef<HTMLDivElement>(null);
  const sessionRef = useRef<PickSession>(null);
  const hasCard = picking.noted !== null;
  useEffect(() => {
    if (!hasCard) {
      layerRef.current?.focus({ preventScroll: true });
    }
  }, [hasCard]);

  useEffect(() => {
    const layer = layerRef.current;
    const marquee = marqueeRef.current;
    if (!(layer && marquee)) {
      return;
    }
    const session = sessionRef.current ?? {
      areaDrag: createAreaDrag(marquee),
      pan: { area: null, last: null },
      pointer: null,
    };
    sessionRef.current = session;
    const stopListening = listenOnLayer(layer, { aim, picking, session });
    const stopReclaiming = reclaimFocus(layer, picking);
    return () => {
      stopListening();
      stopReclaiming();
    };
  }, [aim, picking]);

  return { layerRef, marqueeRef };
}

export function AimLabel({
  component,
  element,
}: {
  component: string | null;
  element: Element;
}) {
  return component === null ? (
    `<${element.localName}>`
  ) : (
    <>
      {component}
      <span className="dt-outline-tag">{element.localName}</span>
    </>
  );
}

export function PickLayer({ picking }: { picking: Picking }) {
  const aim = useAim((element) => {
    picking.onRest?.(element);
  });
  const { layerRef, marqueeRef } = usePickEvents(picking, aim);
  const { aimed } = aim;
  const shown = aimed === picking.noted ? null : aimed;
  const component = useElementName(picking.naming, aimed);

  return (
    <div
      aria-label="Pick an element on the page"
      className="dt-pick"
      data-noting={picking.noted !== null}
      ref={layerRef}
      role="application"
      tabIndex={-1}
    >
      <ElementOutline
        kind="pick"
        label={shown && <AimLabel component={component} element={shown} />}
        layerRef={layerRef}
        node={shown}
        tone="override"
      />
      <div aria-hidden="true" className="dt-marquee" hidden ref={marqueeRef} />
      <span aria-live="polite" className="dt-sr-only">
        {aimed && `${component ?? ""} ${aimed.localName}`.trim()}
      </span>
    </div>
  );
}
