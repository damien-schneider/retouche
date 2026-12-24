import { locationText } from "../../../element-markdown";
import {
  type EditorId,
  elementSite,
  type VoiceMoment,
} from "../../../protocol";
import { siteEditorUrl } from "../../code/editor-url";
import type { Voice } from "../voice";
import { PointedElement } from "./figure/pointed-element";
import { useShot } from "./figure/use-shot";

export const POINTED_NAME = "Pointed at";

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
  const { shot, url } = useShot(voice, moment.shotId);
  const site = elementSite(moment.element);
  const href = siteEditorUrl(editor, site);
  const Chip = href === null ? "span" : "a";
  return (
    <Chip
      className="dt-voice-attachment"
      href={href ?? undefined}
      title={locationText(site) ?? undefined}
    >
      <PointedElement moment={moment} shot={shot} url={url} />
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
