import { locationText } from "../../../element-markdown";
import type { VoiceMoment } from "../../../protocol";
import { elementTag } from "../../panel/element-names";
import type { Voice } from "../voice";
import { thumbCrop } from "./figure/figure-geometry";
import { useShot } from "./figure/use-shot";

const POINTED_NAME = "Pointed at";

// Cropped from the shot the recorder already took, so a thumbnail costs no capture and no copied DOM.
function Thumb({ moment, voice }: { moment: VoiceMoment; voice: Voice }) {
  const { shot, url } = useShot(voice, moment.shotId);
  if (!shot || url === undefined) {
    return <span aria-hidden="true" className="dt-voice-thumb" />;
  }
  const crop = thumbCrop(moment.rect, shot);
  return (
    <span aria-hidden="true" className="dt-voice-thumb" data-shot="true">
      <img alt="" draggable={false} src={url} style={crop.image} />
      <span className="dt-voice-thumb-mark" style={crop.mark} />
    </span>
  );
}

export function PointedAttachments({
  moments,
  voice,
}: {
  moments: VoiceMoment[];
  voice: Voice;
}) {
  if (moments.length === 0) {
    return null;
  }
  return (
    <ul aria-label={POINTED_NAME} className="dt-voice-attachments">
      {moments.map((moment) => {
        const { element } = moment;
        const site = locationText(
          element.callSite ?? element.componentSite ?? null
        );
        return (
          <li
            className="dt-voice-attachment"
            key={moment.id}
            title={site ?? undefined}
          >
            <Thumb moment={moment} voice={voice} />
            <span className="dt-voice-attachment-name">
              <strong>{elementTag(element.component, element.tag)}</strong>
              {element.text && <span>{element.text}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
