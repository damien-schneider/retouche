import type { ReactNode } from "react";

import { Panel, type PanelHandles } from "../../../panel/panel";
import { PanelHead } from "../../../panel/panel-head";
import { shownSpot, voiceCrumb } from "../../../voice/view/spots/voice-head";
import type { Live } from "../../live";
import type { LivePlace } from "../use-live-place";
import { LiveComposer } from "./live-composer";
import { LiveHistory } from "./live-history";
import { LiveSession } from "./live-session";

interface ContentProps {
  canWrite: boolean;
  isSentToSite: boolean;
  live: Live;
  place: LivePlace;
}

function LiveContent({ canWrite, isSentToSite, live, place }: ContentProps) {
  return (
    <>
      {shownSpot(place.spot, live) === "history" ? (
        <LiveHistory live={live} onOpened={place.back} />
      ) : (
        <LiveSession
          canWrite={canWrite}
          isSentToSite={isSentToSite}
          live={live}
        />
      )}
      <LiveComposer isSentToSite={isSentToSite} live={live} />
    </>
  );
}

export function LivePanel({
  handles,
  pick,
  ...content
}: ContentProps & { handles: PanelHandles; pick: ReactNode }) {
  const { live, place } = content;
  return (
    <Panel
      chrome={null}
      foot={null}
      handles={handles}
      head={
        <PanelHead
          crumb={voiceCrumb({
            onBack: place.back,
            onSpot: place.show,
            spot: place.spot,
            tool: null,
            voice: live,
          })}
          onClose={place.close}
          start={pick}
          tools={null}
        />
      }
      move={place.lastMove}
      view={{
        instanceId: null,
        isOpen: place.isOpen,
        isRestored: place.isRestored,
        placeId: `voice-${place.spot}`,
        propertyFilter: null,
      }}
    >
      {place.isVisited && <LiveContent {...content} />}
    </Panel>
  );
}
