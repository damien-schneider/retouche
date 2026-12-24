"use client";

import { lazy, Suspense, useSyncExternalStore } from "react";

import { OverlayBoundary } from "../client/shell/portal/overlay-boundary";

const LiveLayer = lazy(
  async () => await import("../client/live/view/live-layer")
);

export interface RetoucheLiveProps {
  /**
   * Whether an element can also be picked on the page, its styles read, and a note typed about it.
   * A note travels like something said in a recording. Off by default.
   */
  notes?: boolean;
  /**
   * The path of the app's own `createLiveRoute` route. With it, recordings are sent there as they
   * are made. Without it, they stay in the browser until they are downloaded or sent to a computer.
   */
  sendTo?: string;
  /**
   * Whether this person gets the record button. It hides the button and nothing else, so it is no
   * security boundary: anyone can call the route, and what the server accepts is decided by the
   * `access` option of `createLiveRoute`.
   */
  when: boolean;
}

function logCrash(error: Error): void {
  console.error("[retouche] Live recording crashed.", error);
}

function subscribeToNothing(): () => void {
  return () => {};
}

/** Live recording on a deployed site, for the people who work on it. Nothing loads until `when` is true. */
export function RetoucheLive({
  notes = false,
  sendTo,
  when,
}: RetoucheLiveProps) {
  const isInBrowser = useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false
  );
  if (!(when && isInBrowser)) {
    return null;
  }
  return (
    <OverlayBoundary onCrash={logCrash}>
      <Suspense fallback={null}>
        <LiveLayer hasNotes={notes} sendTo={sendTo ?? null} />
      </Suspense>
    </OverlayBoundary>
  );
}
