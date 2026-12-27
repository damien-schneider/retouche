import { useEffect, useState } from "react";

import type { VoiceStoredShot } from "../../../../protocol";
import type { Recorder, RecorderActions } from "../../voice";

// What showing a shot takes.
export interface ShotSource extends Pick<Recorder, "session" | "shotUrls"> {
  actions: Pick<RecorderActions, "loadShot">;
}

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
export function useShotImage(
  source: Omit<ShotSource, "session">,
  shotId: string | null
): ShotImage {
  const [lost, setLost] = useState<string | null>(null);
  const url = shotId === null ? undefined : source.shotUrls.get(shotId);
  const isLost = shotId !== null && url === undefined && lost === shotId;
  const wanted = url === undefined && !isLost ? shotId : null;
  const { loadShot } = source.actions;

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
export function useShot(source: ShotSource, shotId: string | null): ShownShot {
  const shot = source.session?.shots.find(({ id }) => id === shotId);
  return { ...useShotImage(source, shot?.id ?? null), shot };
}
