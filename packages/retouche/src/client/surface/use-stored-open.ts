import { useState } from "react";
import { z } from "zod";

import {
  type StoredPreference,
  useStoredPreference,
} from "../shell/stored-preference";

const STORED_PANEL: StoredPreference<{ isOpen: boolean }> = {
  fallback: { isOpen: false },
  key: "retouche-panel",
  kind: "session",
  schema: z.object({ isOpen: z.boolean() }),
};

export interface PanelOpening {
  close: () => void;
  isOpen: boolean;
  /** Open since the last page rather than by a press on this one. */
  isRestored: boolean;
  open: () => void;
}

export function useStoredOpen(): PanelOpening {
  const [{ isOpen }, setPanel] = useStoredPreference(STORED_PANEL);
  const [isRestored, setIsRestored] = useState(isOpen);
  return {
    close: () => {
      setPanel({ isOpen: false });
      setIsRestored(false);
    },
    isOpen,
    isRestored,
    open: () => {
      setPanel({ isOpen: true });
    },
  };
}
