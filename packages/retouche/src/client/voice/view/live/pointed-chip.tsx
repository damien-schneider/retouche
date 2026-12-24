import { elementTag } from "../../../panel/element-names";
import { useComponentName } from "../../../picker/notes/element-context";
import type { VoiceFeed } from "../../voice";
import { useLive } from "./live-values";

export function PointedChip({ feed }: { feed: VoiceFeed }) {
  const pointed = useLive(feed, (live) => live.pointed);
  const component = useComponentName(pointed);
  if (!pointed) {
    return (
      <span className="dt-voice-pointing" data-idle="true">
        Point at what you mean
      </span>
    );
  }
  const tag = elementTag(component, pointed.localName);
  return (
    <span className="dt-voice-pointing">
      Pointing at <code key={tag}>{tag}</code>
    </span>
  );
}
