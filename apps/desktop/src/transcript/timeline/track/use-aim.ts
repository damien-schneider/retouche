import { type DOMAttributes, type PointerEvent, useState } from "react";

import type { Aim } from "./tape";

/** What a pointer or the keyboard is on, whether in the words, the elements or the track. */
export interface Aiming {
  aim: Aim | null;
  /** Moved with the keyboard, so the view follows it. */
  isSteered: boolean;
  point: (aim: Aim) => void;
  steer: (aim: Aim) => void;
}

interface AimHeld {
  aiming: Aiming;
  /** For what holds them all: it lets go wherever nothing in it says what is pointed at. */
  holder: DOMAttributes<HTMLElement>;
}

export function useAim(): AimHeld {
  const [aim, setAim] = useState<Aim | null>(null);
  const [isSteered, setIsSteered] = useState(false);

  function letGo(): void {
    setAim(null);
  }

  /** The keyboard scrolls what it lights into view: what passes under a still pointer isn't pointed at. */
  function holdWhileSteered(event: PointerEvent): void {
    if (!isSteered) {
      return;
    }
    if (event.movementX === 0 && event.movementY === 0) {
      event.stopPropagation();
    } else {
      setIsSteered(false);
    }
  }

  const aiming: Aiming = {
    aim,
    isSteered,
    point: setAim,
    steer: (to) => {
      setIsSteered(true);
      setAim(to);
    },
  };
  const holder = {
    onBlur: () => {
      setIsSteered(false);
      letGo();
    },
    onPointerLeave: letGo,
    onPointerMoveCapture: holdWhileSteered,
    onPointerOver: letGo,
    onPointerOverCapture: holdWhileSteered,
  };
  return { aiming, holder };
}
