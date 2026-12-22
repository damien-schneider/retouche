import { useEffect, useState } from "react";

import type { VoiceStoredShot } from "../../../../protocol";
import type { Voice } from "../../voice";

interface ShotImage {
  // The image could not be read; `retry` asks for it again.
  isLost: boolean;
  retry: () => void;
  url: string | undefined;
}

interface ShownShot extends ShotImage {
  shot: VoiceStoredShot | undefined;
}

// A shot's image, loaded the first time something shows it.
export function useShotImage(voice: Voice, shotId: string | null): ShotImage {
  const [lost, setLost] = useState<string | null>(null);
  const url = shotId === null ? undefined : voice.shotUrls.get(shotId);
  const isLost = shotId !== null && url === undefined && lost === shotId;
  const wanted = url === undefined && !isLost ? shotId : null;
  const { loadShot } = voice.actions;

  useEffect(() => {
    if (wanted === null) {
      return;
    }
    let isCurrent = true;
    const load = async () => {
      const loaded = await loadShot(wanted);
      if (isCurrent && loaded === null) {
        setLost(wanted);
      }
    };
    void load();
    return () => {
      isCurrent = false;
    };
  }, [loadShot, wanted]);

  return {
    isLost,
    retry: () => {
      setLost(null);
    },
    url,
  };
}

// The session's shot and its image.
export function useShot(voice: Voice, shotId: string | null): ShownShot {
  const shot = voice.session?.shots.find(({ id }) => id === shotId);
  return { ...useShotImage(voice, shot?.id ?? null), shot };
}
