import { useEffect } from "react";

import type { VoiceStoredShot } from "../../../../protocol";
import type { Voice } from "../../voice";

export interface ShownShot {
  shot: VoiceStoredShot | undefined;
  url: string | undefined;
}

// The session's shot and its image, loaded the first time something shows it.
export function useShot(voice: Voice, shotId: string | null): ShownShot {
  const shot = voice.session?.shots.find(({ id }) => id === shotId);
  const url = shot && voice.shotUrls.get(shot.id);
  const missingShot = shot && url === undefined ? shot.id : null;
  const { loadShot } = voice.actions;

  useEffect(() => {
    if (missingShot !== null) {
      void loadShot(missingShot);
    }
  }, [loadShot, missingShot]);

  return { shot, url };
}
