import { useState } from "react";

import type { LiveActions } from "../../live";

type LoadShot = LiveActions["loadShot"];

interface ShotUrls {
  loadShot: LoadShot;
  shotUrls: ReadonlyMap<string, string>;
}

/** The images already asked for, by shot id, and the way to ask for one more. */
export function useShotUrls(load: LoadShot): ShotUrls {
  const [shotUrls, setShotUrls] = useState<ReadonlyMap<string, string>>(
    new Map()
  );
  return {
    loadShot: async (shotId) => {
      const url = await load(shotId);
      if (url !== null) {
        setShotUrls((known) => new Map(known).set(shotId, url));
      }
      return url;
    },
    shotUrls,
  };
}
