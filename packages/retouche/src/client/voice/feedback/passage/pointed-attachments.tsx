import { useRef, useState } from "react";

import { locationText } from "../../../../element-markdown";
import {
  type EditorId,
  elementSite,
  type VoiceMoment,
} from "../../../../protocol";
import { siteEditorUrl } from "../../../code/editor-url";
import { planFigure, type ShotSize } from "../figure/figure-geometry";
import { PointedElement } from "../figure/pointed-element";
import { ShotViewer } from "../figure/shot-viewer";
import { type ShotSource, useShot } from "../figure/use-shot";

export const POINTED_NAME = "Pointed at";

function ShotAttachment({
  moment,
  shot,
  title,
  url,
}: {
  moment: VoiceMoment;
  shot: ShotSize;
  title: string | undefined;
  url: string;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [isZoomed, setIsZoomed] = useState(false);
  return (
    <>
      <button
        aria-haspopup="dialog"
        className="dt-voice-attachment"
        onClick={() => {
          setIsZoomed(true);
        }}
        ref={buttonRef}
        title={title}
        type="button"
      >
        <PointedElement moment={moment} shot={shot} url={url} />
        <span className="dt-sr-only">, open the screenshot</span>
      </button>
      {isZoomed && (
        <ShotViewer
          figure={{
            plan: planFigure({ moment, seed: moment.id, shot }),
            shot,
            url,
          }}
          onClosed={() => {
            setIsZoomed(false);
          }}
          source={buttonRef}
        />
      )}
    </>
  );
}

// With a known editor a chip opens its call site there, as the outline on a feedback's picture does. Without one it opens its screenshot.
function Attachment({
  editor,
  moment,
  shots,
}: {
  editor: EditorId | null;
  moment: VoiceMoment;
  shots: ShotSource;
}) {
  const { shot, url } = useShot(shots, moment.shotId);
  const site = elementSite(moment.element);
  const href = siteEditorUrl(editor, site);
  const title = locationText(site) ?? undefined;
  if (href === null && shot !== undefined && url !== undefined) {
    return (
      <ShotAttachment moment={moment} shot={shot} title={title} url={url} />
    );
  }
  const Chip = href === null ? "span" : "a";
  return (
    <Chip
      className="dt-voice-attachment"
      href={href ?? undefined}
      title={title}
    >
      <PointedElement moment={moment} shot={shot} url={url} />
    </Chip>
  );
}

export function PointedAttachments({
  editor,
  moments,
  shots,
}: {
  editor: EditorId | null;
  moments: VoiceMoment[];
  shots: ShotSource;
}) {
  if (moments.length === 0) {
    return null;
  }
  return (
    <ul aria-label={POINTED_NAME} className="dt-voice-attachments">
      {moments.map((moment) => (
        <li key={moment.id}>
          <Attachment editor={editor} moment={moment} shots={shots} />
        </li>
      ))}
    </ul>
  );
}
