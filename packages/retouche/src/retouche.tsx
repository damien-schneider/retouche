"use client";

import { lazy, Suspense, useSyncExternalStore } from "react";

import type { LayerProps } from "./client/layer";
import { isLoopbackHostname } from "./host/loopback-host";

const Layer =
  process.env.NODE_ENV === "production"
    ? null
    : lazy(async () => await import("./client/layer"));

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
    <Suspense fallback={null}>
      <Layer {...props} />
    </Suspense>
  );
}
