import { useState } from "react";

import { useStoredOpen } from "../../surface/use-stored-open";
import type { PanelMove, VoiceSpot } from "../../use-layer-navigation";

export interface LivePlace {
  back: () => void;
  close: () => void;
  isOpen: boolean;
  isRestored: boolean;
  /** Whether the panel was open at least once: until then, nothing in it is loaded. */
  isVisited: boolean;
  lastMove: PanelMove | null;
  open: () => void;
  show: (spot: VoiceSpot) => void;
  spot: VoiceSpot;
}

/** Whether the panel is open, and what it shows. */
export function useLivePlace(): LivePlace {
  const { open, ...opening } = useStoredOpen();
  const { isOpen } = opening;
  const [isVisited, setIsVisited] = useState(isOpen);
  const [spot, setSpot] = useState<VoiceSpot>("session");
  const [lastMove, setLastMove] = useState<PanelMove | null>(null);
  const show = (next: VoiceSpot) => {
    setSpot(next);
    setLastMove(next === "session" ? "pop" : "push");
  };
  return {
    ...opening,
    back: () => {
      show("session");
    },
    isVisited,
    lastMove,
    open: () => {
      setSpot("session");
      setLastMove(null);
      setIsVisited(true);
      open();
    },
    show,
    spot,
  };
}
