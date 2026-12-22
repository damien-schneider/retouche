import { locationText } from "../../../element-markdown";
import {
  type EditorId,
  elementLabel,
  elementSite,
  type VoiceMoment,
} from "../../../protocol";
import { siteEditorUrl } from "../../code/editor-url";
import { elementTag } from "../../panel/element-names";
import type { Voice } from "../voice";
import { thumbCrop } from "./figure/figure-geometry";
import { useShot } from "./figure/use-shot";

export const POINTED_NAME = "Pointed at";

// Cropped from the shot the recorder already took, so a thumbnail costs no capture and no copied DOM.
function Thumb({ moment, voice }: { moment: VoiceMoment; voice: Voice }) {
  const { shot, url } = useShot(voice, moment.shotId);
  if (!shot || url === undefined) {
    return <span aria-hidden="true" className="dt-voice-thumb" />;
  }
  const crop = thumbCrop(moment, shot);
  return (
    <span aria-hidden="true" className="dt-voice-thumb" data-shot="true">
      <img alt="" draggable={false} src={url} style={crop.image} />
      <svg style={crop.image} viewBox={`0 0 ${shot.width} ${shot.height}`}>
        <path className="dt-voice-thumb-mark" d={crop.mark} />
      </svg>
    </span>
  );
}

// With a known editor a chip opens its call site there, as the outline on a feedback's picture does.
function Attachment({
  editor,
  moment,
  voice,
}: {
  editor: EditorId | null;
  moment: VoiceMoment;
  voice: Voice;
}) {
  const { element } = moment;
  const label = elementLabel(element);
  const site = elementSite(element);
  const href = siteEditorUrl(editor, site);
  const Chip = href === null ? "span" : "a";
  return (
    <Chip
      className="dt-voice-attachment"
      href={href ?? undefined}
      title={locationText(site) ?? undefined}
    >
      <Thumb moment={moment} voice={voice} />
      <span className="dt-voice-attachment-name">
        <strong>{elementTag(element.component, element.tag)}</strong>
        {label !== "" && <span>{label}</span>}
      </span>
    </Chip>
  );
}

export function PointedAttachments({
  editor,
  moments,
  voice,
}: {
  editor: EditorId | null;
  moments: VoiceMoment[];
  voice: Voice;
}) {
  if (moments.length === 0) {
    return null;
  }
  return (
    <ul aria-label={POINTED_NAME} className="dt-voice-attachments">
      {moments.map((moment) => (
        <li key={moment.id}>
          <Attachment editor={editor} moment={moment} voice={voice} />
        </li>
      ))}
    </ul>
  );
}
