import { useLive } from "../core/use-live";
import type { LiveOptions } from "../live";
import { LiveOverlay } from "./live-overlay";

export default function LiveLayer({ sendTo }: LiveOptions) {
  const live = useLive({ sendTo });
  return <LiveOverlay isSentToSite={sendTo !== null} live={live} />;
}
