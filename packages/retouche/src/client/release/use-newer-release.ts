import { useEffect, useState } from "react";

import { ENDPOINTS, releaseSchema } from "../../protocol";
import { callDevRoute } from "../route/dev-route";

export function useNewerRelease(isRouteReady: boolean): string | null {
  const [update, setUpdate] = useState<string | null>(null);
  useEffect(() => {
    if (!isRouteReady) {
      return;
    }
    const aborter = new AbortController();
    const check = async () => {
      // A route that can't answer leaves the release unknown, shown as no update.
      const release = await callDevRoute({
        endpoint: ENDPOINTS.release,
        schema: releaseSchema,
        signal: aborter.signal,
      }).catch(() => null);
      if (release !== null && !aborter.signal.aborted) {
        setUpdate(release.update);
      }
    };
    void check();
    return () => {
      aborter.abort();
    };
  }, [isRouteReady]);
  return update;
}
