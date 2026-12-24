import { Tooltip } from "@base-ui/react/tooltip";
import {
  type CSSProperties,
  type RefObject,
  use,
  useEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";

import { cssPixels } from "../../css-pixels";
import { ElementOutline } from "../../dots/element-outline";
import { onPageLayoutChange, useIsScrolling } from "../../dots/page-layout";
import { type ClipCache, clippedBox, isCovered } from "../../dots/visible-box";
import { presence } from "../../motion/presence";
import { claimLostFocus } from "../../shell/focused-element";
import { useHeldWhileHovered } from "../../shell/hover-target";
import { PopupContainer } from "../../shell/portal/overlay-root";
import { visibleViewport } from "../aim/visible-viewport";

export interface MarkedNote<Id extends number | string> {
  element: Element;
  id: Id;
  text: string;
}

interface MarkerAnchor {
  id: number | string;
  isClipped: boolean;
  x: number;
  y: number;
}

const MARKER_SPACING = 24;
const MARKER_GAP = 6;
const VIEWPORT_EDGE = 6;
const FALLBACK_LINE = 22;
const WIDE_FROM = 10;
const PIN_WIDTH = { narrow: 22, wide: 29 } as const;
const NOTE_GAP = 4;

function collides(placed: MarkerAnchor[], x: number, y: number): boolean {
  return placed.some(
    (other) =>
      !other.isClipped &&
      Math.abs(other.x - x) < MARKER_SPACING &&
      Math.abs(other.y - y) < MARKER_SPACING
  );
}

function pinWidth(number: number): number {
  return number < WIDE_FROM ? PIN_WIDTH.narrow : PIN_WIDTH.wide;
}

function firstLineMiddle(element: Element, rect: DOMRect): number {
  const style = getComputedStyle(element);
  const inset = cssPixels(style.paddingTop) + cssPixels(style.borderTopWidth);
  const lineHeight =
    [cssPixels(style.lineHeight), cssPixels(style.fontSize) * 1.2].find(
      (height) => height > 0
    ) ?? FALLBACK_LINE;
  const line = Math.min(lineHeight, Math.max(rect.height - inset, 0));
  return rect.top + inset + line / 2;
}

function freeX(
  placed: MarkerAnchor[],
  anchor: { floor: number; x: number; y: number }
): number {
  const { floor, y } = anchor;
  let x = Math.max(anchor.x, floor);
  while (collides(placed, x, y) && x - MARKER_SPACING >= floor) {
    x -= MARKER_SPACING;
  }
  while (collides(placed, x, y)) {
    x += MARKER_SPACING;
  }
  return x;
}

type AnyNote = MarkedNote<number | string>;

function measure(notes: readonly AnyNote[], origin: DOMRect): MarkerAnchor[] {
  const placed: MarkerAnchor[] = [];
  const edge = visibleViewport().left - origin.left + VIEWPORT_EDGE;
  const clips: ClipCache = new Map();
  for (const [index, { element, id }] of notes.entries()) {
    const placement = element.isConnected ? clippedBox(element, clips) : null;
    if (!placement) {
      continue;
    }
    const { box, seen } = placement;
    const rect = seen ?? box;
    const middle = firstLineMiddle(element, rect);
    const y = middle - origin.top;
    const x = freeX(placed, {
      floor: edge + pinWidth(index + 1),
      x: rect.left - origin.left - MARKER_GAP,
      y,
    });
    const isClipped = !seen || isCovered(element, seen.left + 1, middle);
    placed.push({ id, isClipped, x, y });
  }
  return placed;
}

function sameAnchor(anchor: MarkerAnchor, other: MarkerAnchor | undefined) {
  return (
    other !== undefined &&
    anchor.id === other.id &&
    anchor.isClipped === other.isClipped &&
    Math.round(anchor.x) === Math.round(other.x) &&
    Math.round(anchor.y) === Math.round(other.y)
  );
}

function sameAnchors(a: MarkerAnchor[], b: MarkerAnchor[]): boolean {
  return (
    a.length === b.length &&
    a.every((anchor, index) => sameAnchor(anchor, b[index]))
  );
}

function useMarkerAnchors(
  layerRef: RefObject<HTMLElement | null>,
  notes: readonly AnyNote[]
): MarkerAnchor[] {
  const [anchors, setAnchors] = useState<MarkerAnchor[]>([]);
  const published = useRef(anchors);
  useEffect(() => {
    const update = () => {
      const layer = layerRef.current;
      if (!layer) {
        return;
      }
      const next = measure(notes, layer.getBoundingClientRect());
      if (!sameAnchors(published.current, next)) {
        published.current = next;
        setAnchors(next);
      }
    };
    update();
    return onPageLayoutChange(() => {
      flushSync(update);
    });
  }, [layerRef, notes]);
  return anchors;
}

function markerStyle({ isClipped, x, y }: MarkerAnchor): CSSProperties {
  return {
    translate: `${x}px ${y}px`,
    visibility: isClipped ? "hidden" : undefined,
  };
}

function useFocusAfterEditing(
  isEditing: boolean,
  isPicking: boolean
): RefObject<HTMLButtonElement | null> {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(isEditing);
  useEffect(() => {
    if (wasEditing.current && !isEditing && !isPicking) {
      claimLostFocus(buttonRef.current);
    }
    wasEditing.current = isEditing;
  }, [isEditing, isPicking]);
  return buttonRef;
}

function MarkerNote({ text }: { text: string }) {
  const container = use(PopupContainer);
  return (
    <Tooltip.Portal container={container}>
      <Tooltip.Positioner
        align="start"
        collisionPadding={VIEWPORT_EDGE}
        side="top"
        sideOffset={NOTE_GAP}
      >
        <Tooltip.Popup aria-hidden="true" className="dt-tip dt-marker-note">
          {text}
        </Tooltip.Popup>
      </Tooltip.Positioner>
    </Tooltip.Portal>
  );
}

function Marker({
  anchor,
  isEditing,
  isOut,
  isPicking,
  number,
  onHover,
  onOpen,
  text,
}: {
  anchor: MarkerAnchor;
  isEditing: boolean;
  isOut: boolean;
  isPicking: boolean;
  number: number;
  onHover: (isHovered: boolean) => void;
  onOpen: () => void;
  text: string;
}) {
  const buttonRef = useFocusAfterEditing(isEditing, isPicking);
  const [place, hover] = useHeldWhileHovered(anchor, onHover);

  return (
    <span
      className="dt-marker"
      data-out={isOut}
      data-wide={number >= WIDE_FROM}
      inert={isOut}
      ref={presence}
      style={markerStyle({ ...anchor, x: place.x, y: place.y })}
    >
      <Tooltip.Root disableHoverablePopup disabled={isEditing}>
        <Tooltip.Trigger
          aria-expanded={isEditing}
          aria-label={`Note ${number}: ${text}`}
          className="dt-marker-pin"
          delay={0}
          onClick={onOpen}
          {...hover}
          ref={buttonRef}
          type="button"
        >
          <span>{number}</span>
        </Tooltip.Trigger>
        <MarkerNote text={text} />
      </Tooltip.Root>
    </span>
  );
}

interface NoteMarkersProps<Id extends number | string> {
  isPicking: boolean;
  layerRef: RefObject<HTMLElement | null>;
  list: readonly MarkedNote<Id>[];
  /** The element whose note is open, or null. */
  noted: Element | null;
  onOpen: (note: MarkedNote<Id>) => void;
  /** The note being edited, or null. */
  openId: Id | null;
}

export function NoteMarkers<Id extends number | string>({
  isPicking,
  layerRef,
  list,
  noted,
  onOpen,
  openId,
}: NoteMarkersProps<Id>) {
  const anchors = useMarkerAnchors(layerRef, list);
  const isScrolling = useIsScrolling();
  const [hovered, setHovered] = useState<MarkedNote<Id> | null>(null);
  const shownHover =
    hovered && list.includes(hovered) && hovered.element !== noted
      ? hovered.element
      : null;

  return (
    <>
      <ElementOutline
        kind="hover"
        layerRef={layerRef}
        node={shownHover}
        tone="note"
      />
      {anchors.map((anchor) => {
        const index = list.findIndex(({ id }) => id === anchor.id);
        const note = list[index];
        return (
          note && (
            <Marker
              anchor={anchor}
              isEditing={note.id === openId}
              isOut={isScrolling(note.element)}
              isPicking={isPicking}
              key={note.id}
              number={index + 1}
              onHover={(isHovered) => {
                setHovered(isHovered ? note : null);
              }}
              onOpen={() => {
                onOpen(note);
              }}
              text={note.text}
            />
          )
        );
      })}
    </>
  );
}
