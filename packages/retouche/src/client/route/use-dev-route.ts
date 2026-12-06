import { useEffect, useState } from "react";

import { probeDevRoute, type RouteProbe } from "./dev-route";

export type DevRouteState = { kind: "checking" } | RouteProbe;

export type RefreshRoute = () => Promise<void>;

// A check that fails once the route answered keeps it, so shown code stays.
function settled(current: DevRouteState, probed: RouteProbe): DevRouteState {
  const hasFailed = probed.kind === "missing" || probed.kind === "refused";
  return current.kind === "ready" && hasFailed ? current : probed;
}

export function useDevRoute(
  isVoiceOn: boolean
): readonly [DevRouteState, RefreshRoute] {
  const [route, setRoute] = useState<DevRouteState>({ kind: "checking" });

  useEffect(() => {
    let isCurrent = true;
    const probe = async () => {
      const probed = await probeDevRoute(isVoiceOn);
      if (isCurrent) {
        setRoute((current) => settled(current, probed));
      }
    };
    void probe();
    const onFocus = () => {
      void probe();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      isCurrent = false;
      window.removeEventListener("focus", onFocus);
    };
  }, [isVoiceOn]);

  const refresh = async () => {
    const probed = await probeDevRoute(isVoiceOn);
    setRoute((current) => settled(current, probed));
  };
  return [route, refresh] as const;
}
