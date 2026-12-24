import { type RefObject, useRef, useState } from "react";
import { flushSync } from "react-dom";

import { elementTag } from "../../panel/element-names";
import { OverlayRoot } from "../../shell/portal/overlay-root";
import { ShadowPortal } from "../../shell/portal/shadow-portal";
import { useTheme } from "../../theme/use-theme";
import { PointedOutline } from "../../voice/page/pointed-outline";
import { useLive as useLiveValue } from "../../voice/view/live/live-values";
import { PHASE_TRAITS, type RecorderPhase } from "../../voice/voice";
import type { Live } from "../live";
import { liftAboveKeyboard } from "./keyboard-inset";
import { OpenButton, RecordingBar } from "./live-dock";
import { LIVE_OVERLAY_STYLES } from "./live-overlay-styles";
import { NotesLayer } from "./notes/notes-layer";
import { PickingBar } from "./notes/picking-bar";
import { type LiveNotes, useLiveNotes } from "./notes/use-live-notes";
import { LivePanel } from "./panel/live-panel";

const PHASE_ANNOUNCEMENTS: Record<RecorderPhase, string> = {
  idle: "",
  paused: "Recording paused",
  recording: "Recording",
  starting: "Waiting for the microphone",
};

function LiveOutline({ live }: { live: Live }) {
  const pointed = useLiveValue(live.feed, (values) => values.pointed);
  const shown = PHASE_TRAITS[live.phase].isHearing ? pointed : null;
  return (
    <PointedOutline
      label={shown && <>{elementTag(null, shown.localName)}</>}
      node={shown}
    />
  );
}

function needsAttention({ isBlocked, listener, problem, upload }: Live) {
  const isListenerLost = listener.kind === "off" && listener.problem === "gone";
  const isNewProblem =
    problem === "save-failed" || (problem !== null && !isBlocked);
  return isListenerLost || upload === "failed" || isNewProblem;
}

export interface LiveOverlayProps {
  /** Whether an element can be picked and written about, as well as talked about. */
  hasNotes: boolean;
  isSentToSite: boolean;
  live: Live;
}

interface LivePlaceProps extends LiveOverlayProps {
  openRef: RefObject<HTMLButtonElement | null>;
}

function WritingPlace({ live, notes }: { live: Live; notes: LiveNotes }) {
  return (
    <>
      <NotesLayer notes={notes} />
      <PickingBar live={live} notes={notes} />
    </>
  );
}

// The panel stays open underneath a recording or a note: it comes back when that ends or can't start.
function LivePlace({ hasNotes, isSentToSite, live, openRef }: LivePlaceProps) {
  const [isOpen, setIsOpen] = useState(false);
  const notes = useLiveNotes(live);
  if (PHASE_TRAITS[live.phase].isUnderway) {
    return (
      <RecordingBar
        isFocusOurs={isOpen}
        live={live}
        onStop={() => {
          setIsOpen(true);
          live.actions.stop();
        }}
      />
    );
  }
  if (hasNotes && notes.isPicking) {
    return <WritingPlace live={live} notes={notes} />;
  }
  if (!isOpen) {
    return (
      <OpenButton
        needsAttention={needsAttention(live)}
        onOpen={() => {
          setIsOpen(true);
        }}
        ref={openRef}
      />
    );
  }
  return (
    <LivePanel
      isSentToSite={isSentToSite}
      live={live}
      onClose={() => {
        // The button exists once the panel is gone, and takes the focus the panel held.
        flushSync(() => {
          setIsOpen(false);
        });
        openRef.current?.focus({ preventScroll: true });
      }}
      onWrite={hasNotes ? notes.start : null}
    />
  );
}

export function LiveOverlay(props: LiveOverlayProps) {
  const { live } = props;
  const { theme } = useTheme();
  const openRef = useRef<HTMLButtonElement>(null);
  return (
    <ShadowPortal styles={LIVE_OVERLAY_STYLES}>
      <OverlayRoot keys={liftAboveKeyboard} theme={theme}>
        <LiveOutline live={live} />
        <span className="dt-sr-only" role="status">
          {PHASE_ANNOUNCEMENTS[live.phase]}
        </span>
        <LivePlace {...props} openRef={openRef} />
      </OverlayRoot>
    </ShadowPortal>
  );
}
