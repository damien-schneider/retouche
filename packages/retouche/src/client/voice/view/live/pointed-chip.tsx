import { elementTag } from "../../../panel/element-names";
import { useElementName } from "../../../picker/element/element-naming";
import type { Recorder } from "../../voice";
import { useLive } from "./live-values";

export function PointedChip({
  feed,
  naming,
}: Pick<Recorder, "feed" | "naming">) {
  const pointed = useLive(feed, (live) => live.pointed);
  const component = useElementName(naming, pointed);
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
