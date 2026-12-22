import { type HTMLAttributes, useEffect, useState } from "react";

import { useLatestEvent } from "../../use-latest-event";

export const UNDO_MS = 6000;

// Time stops while the pointer or the keyboard is on the undo, so reaching for it never loses it.
type Holders = Required<
  Pick<
    HTMLAttributes<HTMLElement>,
    "onBlur" | "onFocus" | "onPointerEnter" | "onPointerLeave"
  >
>;

interface Hold {
  holders: Holders;
  isHeld: boolean;
}

function useHold(): Hold {
  const [isPointed, setIsPointed] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  return {
    holders: {
      onBlur: (event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setIsFocused(false);
        }
      },
      onFocus: (event) => {
        setIsFocused(event.target.matches(":focus-visible"));
      },
      onPointerEnter: () => {
        setIsPointed(true);
      },
      onPointerLeave: () => {
        setIsPointed(false);
      },
    },
    isHeld: isPointed || isFocused,
  };
}

// `offered` is what the undo would bring back, null when there is none: offering something else starts over.
export function useUndoWindow(
  offered: string | readonly object[] | null,
  onExpire: () => void
): Holders {
  const { holders, isHeld } = useHold();
  const expire = useLatestEvent(onExpire);
  useEffect(() => {
    if (offered === null || isHeld) {
      return;
    }
    const timer = window.setTimeout(expire, UNDO_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [expire, offered, isHeld]);
  return holders;
}
