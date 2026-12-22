import { useState } from "react";
import { flushSync } from "react-dom";
import { z } from "zod";

import type { OverrideInstance } from "./fiber/scan-overrides";
import type { Lens } from "./panel/property-lenses";
import { type Picked, pickOf } from "./selection";
import {
  type StoredPreference,
  useStoredPreference,
} from "./shell/stored-preference";

export type PanelMove = "push" | "pop" | "step" | "lens";

export const VOICE_SPOTS = ["session", "history"] as const;

export type VoiceSpot = (typeof VOICE_SPOTS)[number];

export interface LayerNavigation {
  back: () => void;
  close: () => void;
  element: Element | null;
  filterProperty: (lens: Lens | null) => void;
  follow: (picked: Picked) => void;
  inspectElement: (element: Element) => void;
  isOpen: boolean;
  isVoice: boolean;
  isRestored: boolean;
  lastMove: PanelMove | null;
  open: (options: { resume: boolean }) => void;
  openVoice: () => void;
  picked: Picked | null;
  showOverrides: () => void;
  showVoiceSpot: (spot: VoiceSpot) => void;
  placeId: string | null;
  propertyFilter: Lens | null;
  select: (instance: OverrideInstance, instances: OverrideInstance[]) => void;
  step: (instance: OverrideInstance, instances: OverrideInstance[]) => void;
  voiceSpot: VoiceSpot | null;
}

interface Place {
  element: Element | null;
  picked: Picked | null;
  voiceSpot: VoiceSpot | null;
}

const OVERVIEW: Place = { element: null, picked: null, voiceSpot: null };
const VOICE_SESSION: Place = {
  element: null,
  picked: null,
  voiceSpot: "session",
};
const STORED_PANEL: StoredPreference<{ isOpen: boolean }> = {
  fallback: { isOpen: false },
  key: "retouche-panel",
  kind: "session",
  schema: z.object({ isOpen: z.boolean() }),
};

type PanelView = "review" | "session";

const STORED_VIEW: StoredPreference<PanelView> = {
  fallback: "review",
  key: "retouche-view",
  kind: "session",
  schema: z.enum(["review", "session"]),
};

function useStoredOpen() {
  const [panel, setPanel] = useStoredPreference(STORED_PANEL);
  const setIsOpen = (isOpen: boolean) => {
    setPanel({ isOpen });
  };
  return [panel.isOpen, setIsOpen] as const;
}

// React restores scroll offsets once focus leaves a removed row, cancelling a smooth scroll begun before the commit.
function revealAfter(instance: OverrideInstance, commit: () => void): void {
  flushSync(commit);
  instance.node?.scrollIntoView({ block: "nearest" });
}

type PlaceNavigation = Pick<
  LayerNavigation,
  | "back"
  | "element"
  | "filterProperty"
  | "follow"
  | "isVoice"
  | "lastMove"
  | "picked"
  | "placeId"
  | "propertyFilter"
  | "step"
  | "voiceSpot"
>;

interface PlaceState {
  inspect: (next: Place, move: PanelMove | null) => void;
  move: (next: Place, move: PanelMove | null) => void;
  navigation: PlaceNavigation;
  place: Place;
}

function placeIdOf(place: Place, inspection: number): string | null {
  if (place.element !== null || place.picked !== null) {
    return `inspect-${inspection}`;
  }
  return place.voiceSpot === null ? null : `voice-${place.voiceSpot}`;
}

function isVoiceNested(place: Place): boolean {
  return place.voiceSpot !== null && place.voiceSpot !== "session";
}

// The place, with whether it is the session kept across reloads.
function useStoredPlace(
  isVoiceOffered: boolean
): [Place, (next: Place) => void] {
  const [view, setView] = useStoredPreference(STORED_VIEW);
  const [place, setPlace] = useState(
    view === "session" ? VOICE_SESSION : OVERVIEW
  );
  // With voice turned off, nothing on screen leads out of a kept session.
  const isStranded = place.voiceSpot !== null && !isVoiceOffered;
  const goTo = (next: Place) => {
    setPlace(next);
    setView(next.voiceSpot === null ? "review" : "session");
  };
  return [isStranded ? OVERVIEW : place, goTo];
}

function usePlace(isVoiceOffered: boolean): PlaceState {
  const [place, setPlace] = useStoredPlace(isVoiceOffered);
  const [inspection, setInspection] = useState(0);
  const [lastMove, setLastMove] = useState<PanelMove | null>(null);
  const [propertyFilter, setPropertyFilter] = useState<Lens | null>(null);
  const move = (next: Place, nextMove: PanelMove | null) => {
    setPlace(next);
    setLastMove(nextMove);
  };
  return {
    inspect: (next, nextMove) => {
      move(next, nextMove);
      setInspection((count) => count + 1);
    },
    move,
    navigation: {
      back: () => {
        move(isVoiceNested(place) ? VOICE_SESSION : OVERVIEW, "pop");
      },
      element: place.element,
      filterProperty: (lens) => {
        setPropertyFilter(lens);
        setLastMove("lens");
      },
      follow: (picked) => {
        move({ element: null, picked, voiceSpot: null }, lastMove);
      },
      isVoice: place.voiceSpot !== null,
      lastMove,
      picked: place.picked,
      placeId: placeIdOf(place, inspection),
      propertyFilter,
      step: (instance, instances) => {
        revealAfter(instance, () => {
          move(
            {
              element: null,
              picked: pickOf(instance, instances),
              voiceSpot: null,
            },
            "step"
          );
        });
      },
      voiceSpot: place.voiceSpot,
    },
    place,
  };
}

export function useLayerNavigation(isVoiceOffered: boolean): LayerNavigation {
  const [isOpen, setIsOpen] = useStoredOpen();
  const [isRestored, setIsRestored] = useState(isOpen);
  const { inspect, move, navigation, place } = usePlace(isVoiceOffered);
  const show = (next: Place) => {
    inspect(next, isOpen ? "push" : null);
    setIsOpen(true);
  };

  return {
    ...navigation,
    close: () => {
      setIsOpen(false);
      setIsRestored(false);
    },
    inspectElement: (element) => {
      show({ element, picked: null, voiceSpot: null });
    },
    isOpen,
    isRestored,
    open: ({ resume }) => {
      setIsOpen(true);
      move(resume ? place : OVERVIEW, null);
    },
    openVoice: () => {
      show(VOICE_SESSION);
    },
    showOverrides: () => {
      move(OVERVIEW, "pop");
    },
    showVoiceSpot: (spot) => {
      inspect(
        { element: null, picked: null, voiceSpot: spot },
        spot === "session" ? "pop" : "push"
      );
    },
    select: (instance, instances) => {
      revealAfter(instance, () => {
        show({
          element: null,
          picked: pickOf(instance, instances),
          voiceSpot: null,
        });
      });
    },
  };
}
