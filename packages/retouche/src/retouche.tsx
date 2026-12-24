"use client";

import { lazy, Suspense, useSyncExternalStore } from "react";

import type { LayerProps } from "./client/layer";
import { OverlayBoundary } from "./client/shell/portal/overlay-boundary";
import { isLoopbackHostname } from "./host/loopback-host";

const Layer =
  process.env.NODE_ENV === "production"
    ? null
    : lazy(async () => await import("./client/layer"));

function logCrash(error: Error): void {
  console.error("[retouche] The overlay crashed.", error);
}

interface RetoucheProps extends LayerProps {
  anyHost?: boolean;
}

function subscribeToNothing(): () => void {
  return () => {};
}

export function Retouche({ anyHost = false, ...props }: RetoucheProps) {
  const isShown = useSyncExternalStore(
    subscribeToNothing,
    () => anyHost || isLoopbackHostname(location.hostname),
    () => false
  );

  if (!(Layer && isShown)) {
    return null;
  }
  return (
    <OverlayBoundary onCrash={logCrash}>
      <Suspense fallback={null}>
        <Layer {...props} />
      </Suspense>
    </OverlayBoundary>
  );
}
