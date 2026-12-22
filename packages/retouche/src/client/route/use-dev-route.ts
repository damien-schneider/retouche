import {
  type Dispatch,
  type RefObject,
  type SetStateAction,
  useEffect,
  useRef,
  useState,
} from "react";

import { probeDevRoute, type RouteProbe } from "./dev-route";

export type DevRouteState = { kind: "checking" } | RouteProbe;

export type RefreshRoute = () => Promise<void>;

// How long the page leaves an agent that was still answering when the dev server listed them.
const LISTING_MS = 2000;

// A check that fails once the route answered keeps it, so shown code stays.
function settled(current: DevRouteState, probed: RouteProbe): DevRouteState {
  const hasFailed = probed.kind === "missing" || probed.kind === "refused";
  return current.kind === "ready" && hasFailed ? current : probed;
}

interface RouteCheck {
  setRoute: Dispatch<SetStateAction<DevRouteState>>;
  turns: RefObject<number>;
}

// A dev server that restarts can answer an old check after a newer one.
async function checkRoute(
  { setRoute, turns }: RouteCheck,
  isVoiceOn: boolean
): Promise<void> {
  const turn = turns.current + 1;
  turns.current = turn;
  const probed = await probeDevRoute(isVoiceOn);
  if (turn === turns.current) {
    setRoute((current) => settled(current, probed));
  }
}

export function useDevRoute(
  isVoiceOn: boolean
): readonly [DevRouteState, RefreshRoute] {
  const [route, setRoute] = useState<DevRouteState>({ kind: "checking" });
  const turns = useRef(0);
  const isListing = route.kind === "ready" && route.status.isListing;

  useEffect(() => {
    const check = () => {
      void checkRoute({ setRoute, turns }, isVoiceOn);
    };
    check();
    window.addEventListener("focus", check);
    return () => {
      turns.current += 1;
      window.removeEventListener("focus", check);
    };
  }, [isVoiceOn]);

  useEffect(() => {
    if (!isListing) {
      return;
    }
    const again = window.setInterval(() => {
      void checkRoute({ setRoute, turns }, isVoiceOn);
    }, LISTING_MS);
    return () => {
      window.clearInterval(again);
    };
  }, [isListing, isVoiceOn]);

  const refresh = async () => {
    await checkRoute({ setRoute, turns }, isVoiceOn);
  };
  return [route, refresh] as const;
}
