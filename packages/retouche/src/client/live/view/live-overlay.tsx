import type { RefCallback } from "react";

import { PickToggle } from "../../picker/pick-toggle";
import { OverlayRoot } from "../../shell/portal/overlay-root";
import { plainKeys } from "../../shell/portal/plain-keys";
import { ShadowPortal } from "../../shell/portal/shadow-portal";
import { DockedSurface } from "../../surface/docked-surface";
import type { GripProps } from "../../surface/gestures/use-snap-drag";
import { Toolbar } from "../../surface/toolbar";
import { type Dock, useDock } from "../../surface/use-dock";
import { useTheme } from "../../theme/use-theme";
import { VoicePageLayer } from "../../voice/page/voice-page-layer";
import { hasNewProblem, PHASE_TRAITS } from "../../voice/voice";
import { VoiceToggle } from "../../voice/voice-toggle";
import type { Live } from "../live";
import { LIVE_OVERLAY_STYLES } from "./live-overlay-styles";
import { LiveNotesTray } from "./notes/live-notes-tray";
import { NotesLayer } from "./notes/notes-layer";
import { type LiveNotes, useLiveNotes } from "./notes/use-live-notes";
import { LivePanel } from "./panel/live-panel";
import { type LivePlace, useLivePlace } from "./use-live-place";

export const OPEN_NAME = "Open Retouche";

export interface LiveOverlayProps {
  /** Whether an element can be picked and written about, as well as talked about. */
  hasNotes: boolean;
  isSentToSite: boolean;
  live: Live;
}

function needsAttention(live: Live): boolean {
  const { listener, upload } = live;
  const isListenerLost = listener.kind === "off" && listener.problem === "gone";
  return isListenerLost || upload === "failed" || hasNewProblem(live);
}

function placeKeys(place: LivePlace): RefCallback<HTMLElement> {
  return plainKeys(({ key }) => {
    if (key !== "Escape" || !place.isOpen) {
      return false;
    }
    if (place.spot === "history") {
      place.back();
    } else {
      place.close();
    }
    return true;
  });
}

function LiveToolbar({
  grip,
  live,
  notes,
  place,
}: {
  grip: GripProps;
  live: Live;
  notes: LiveNotes | null;
  place: LivePlace;
}) {
  return (
    <Toolbar
      grip={grip}
      isOpen={place.isOpen}
      onOpen={place.open}
      open={{ face: null, name: OPEN_NAME }}
    >
      <NotesToggle live={live} notes={notes} />
      <VoiceToggle
        isAlerting={needsAttention(live)}
        isPlaceShown={place.isOpen}
        onOpen={place.open}
        place="bar"
        voice={live}
      />
    </Toolbar>
  );
}

// A note joins the session between recordings: one can't be written while a recording holds it.
function NotesToggle({ live, notes }: { live: Live; notes: LiveNotes | null }) {
  if (notes === null || PHASE_TRAITS[live.phase].isUnderway) {
    return null;
  }
  return (
    <PickToggle
      isDisabled={live.isSettling}
      isPicking={notes.isPicking}
      onToggle={notes.isPicking ? notes.stop : notes.start}
    />
  );
}

function WritingPlace({
  dock,
  isPanelOpen,
  live,
  notes,
}: {
  dock: Dock;
  isPanelOpen: boolean;
  live: Live;
  notes: LiveNotes;
}) {
  const isTaken = PHASE_TRAITS[live.phase].isUnderway || live.isSettling;
  return isTaken || !notes.isPicking ? null : (
    <>
      <NotesLayer notes={notes} />
      <LiveNotesTray
        dock={dock}
        isPanelOpen={isPanelOpen}
        live={live}
        notes={notes}
      />
    </>
  );
}

export function LiveOverlay({
  hasNotes,
  isSentToSite,
  live,
}: LiveOverlayProps) {
  const { theme } = useTheme();
  const place = useLivePlace();
  const dock = useDock(place.isOpen);
  const written = useLiveNotes(live);
  const notes = hasNotes ? written : null;
  return (
    <ShadowPortal styles={LIVE_OVERLAY_STYLES}>
      <OverlayRoot keys={placeKeys(place)} theme={theme}>
        <VoicePageLayer voice={live} />
        <DockedSurface
          renderBar={(grip) => (
            <LiveToolbar grip={grip} live={live} notes={notes} place={place} />
          )}
          dock={dock}
          isOpen={place.isOpen}
          onClose={place.close}
          renderPanel={(handles) => (
            <LivePanel
              handles={handles}
              isSentToSite={isSentToSite}
              live={live}
              pick={<NotesToggle live={live} notes={notes} />}
              place={place}
              canWrite={hasNotes}
            />
          )}
        />
        {notes !== null && (
          <WritingPlace
            dock={dock}
            isPanelOpen={place.isOpen}
            live={live}
            notes={notes}
          />
        )}
      </OverlayRoot>
    </ShadowPortal>
  );
}
