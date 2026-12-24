import { useLive } from "../core/use-live";
import { useRouteTranscribers } from "../core/use-route-transcribers";
import type { LiveOptions } from "../live";
import { LiveOverlay } from "./live-overlay";

function LiveRecorder(options: LiveOptions) {
  const live = useLive(options);
  return <LiveOverlay isSentToSite={options.sendTo !== null} live={live} />;
}

// A recording the last page left open resumes as the recorder mounts, so it must know how to listen by then.
export default function LiveLayer({ sendTo }: Pick<LiveOptions, "sendTo">) {
  const transcribers = useRouteTranscribers(sendTo);
  return transcribers === null ? null : (
    <LiveRecorder sendTo={sendTo} transcribers={transcribers} />
  );
}
