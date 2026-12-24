import { useLive } from "../core/use-live";
import { useRouteTranscribers } from "../core/use-route-transcribers";
import type { LiveOptions } from "../live";
import { LiveOverlay } from "./live-overlay";

interface LiveLayerProps extends Pick<LiveOptions, "sendTo"> {
  hasNotes: boolean;
}

function LiveRecorder({
  hasNotes,
  ...options
}: LiveOptions & Pick<LiveLayerProps, "hasNotes">) {
  const live = useLive(options);
  return (
    <LiveOverlay
      hasNotes={hasNotes}
      isSentToSite={options.sendTo !== null}
      live={live}
    />
  );
}

// A recording the last page left open resumes as the recorder mounts, so it must know how to listen by then.
export default function LiveLayer({ hasNotes, sendTo }: LiveLayerProps) {
  const transcribers = useRouteTranscribers(sendTo);
  return transcribers === null ? null : (
    <LiveRecorder
      hasNotes={hasNotes}
      sendTo={sendTo}
      transcribers={transcribers}
    />
  );
}
