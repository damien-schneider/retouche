import { type RefObject, useEffect, useId, useRef, useState } from "react";

import { locationText } from "../../../../element-markdown";
import {
  type EditorId,
  elementSite,
  type VoiceElement,
  type VoiceMoment,
} from "../../../../protocol";
import { EDITOR_NAME } from "../../../code/code-panel";
import { siteEditorUrl } from "../../../code/editor-url";
import { elementTag } from "../../../panel/element-names";
import { RETRY_NAME } from "../../view/problem/problem-reason";
import { isLanding } from "../../view/run/card-landing";
import type { Voice } from "../../voice";
import { type DevelopEnd, developInto } from "./develop/develop-loop";
import { planFigure } from "./figure-geometry";
import {
  type FigureFocus,
  focusOf,
  type OutlinePlace,
  outlinePlace,
} from "./outline-place";
import { type ShotFigure, ShotPicture, ShotViewer } from "./shot-viewer";
import { useShot } from "./use-shot";

export const FULL_SCREEN_NAME = "Show the screenshot full screen";
export const SHOT_LOST_TEXT = "The screenshot didn’t load.";
const FIT_HEIGHT = "min(56vh, 400px)";
// The tag keeps this far from the picture's edges, and hangs its 24px height plus a gap above the outline.
const TAG = { hang: "30px", inset: "6px" } as const;

type Develop = "deciding" | "developing" | DevelopEnd;

function useDevelop(
  url: string | undefined,
  viewRef: RefObject<HTMLSpanElement | null>
) {
  const [develop, setDevelop] = useState<Develop>(
    url === undefined ? "developing" : "deciding"
  );
  // The card marks itself as landing from a draft after this figure mounts.
  useEffect(() => {
    if (develop === "deciding" && viewRef.current) {
      setDevelop(isLanding(viewRef.current) ? "developing" : "plain");
    }
  }, [develop, viewRef]);
  return { develop, onEnd: setDevelop };
}

function DevelopCanvas({
  focus,
  onEnd,
  url,
}: {
  focus: FigureFocus;
  onEnd: (end: DevelopEnd) => void;
  url: string;
}) {
  // Numbers, not the focus object, keep the ref stable so a re-render never restarts the develop.
  const { x, y } = focus;
  return (
    <canvas
      aria-hidden="true"
      className="dt-voice-develop"
      ref={(canvas) =>
        canvas
          ? developInto(canvas, { focus: { x, y }, url }, onEnd)
          : undefined
      }
    />
  );
}

function ElementName({ element }: { element: VoiceElement }) {
  const site = locationText(elementSite(element));
  return (
    <>
      <strong>{elementTag(element.component, element.tag)}</strong>
      {site !== null && <span>{site}</span>}
    </>
  );
}

// What the outline holds, shown while the pointer rests on the outline or focus is in the figure.
function OutlineTag({
  element,
  id,
  place,
}: {
  element: VoiceElement;
  id: string;
  place: OutlinePlace;
}) {
  // Above the outline, or inside the picture's top when the outline touches it.
  const edge = `max(${TAG.inset}, ${place.edge})`;
  const style = {
    left: place.align === "start" ? edge : undefined,
    maxWidth: `calc(100% - ${TAG.inset} - ${edge})`,
    right: place.align === "end" ? edge : undefined,
    top: `max(${TAG.inset}, calc(${place.box.top} - ${TAG.hang}))`,
  };
  return (
    <span aria-hidden="true" className="dt-voice-tag" id={id} style={style}>
      <ElementName element={element} />
    </span>
  );
}

// Without an editor the outline only names the element, and a click on it still zooms.
function ZoomButton({
  figure,
  isHidden,
  onOpen,
  tagId,
  target,
  viewRef,
}: {
  figure: ShotFigure;
  isHidden: boolean;
  onOpen: () => void;
  tagId: string | undefined;
  target: OutlinePlace["box"] | null;
  viewRef: RefObject<HTMLSpanElement | null>;
}) {
  const { develop, onEnd } = useDevelop(figure.url, viewRef);
  const { height, width } = figure.shot;
  const focus = focusOf(figure.plan, figure.shot);
  const style = {
    "--focus-x": `${focus.x * 100}%`,
    "--focus-y": `${focus.y * 100}%`,
    aspectRatio: `${width} / ${height}`,
  } satisfies Record<string, string>;
  return (
    <button
      aria-describedby={tagId}
      aria-haspopup="dialog"
      aria-label={FULL_SCREEN_NAME}
      className="dt-voice-zoom"
      onClick={onOpen}
      type="button"
    >
      <span
        className="dt-voice-view"
        data-develop={develop}
        data-hidden={isHidden}
        ref={viewRef}
        style={style}
      >
        <ShotPicture figure={figure} />
        {develop === "developing" && figure.url !== undefined && (
          <DevelopCanvas focus={focus} onEnd={onEnd} url={figure.url} />
        )}
        {target && <span className="dt-voice-target" style={target} />}
      </span>
    </button>
  );
}

// A link can't sit inside the zoom button, so it lies over the picture beside it.
function OutlineLink({
  box,
  href,
  tagId,
}: {
  box: OutlinePlace["box"];
  href: string;
  tagId: string;
}) {
  return (
    <a
      aria-describedby={tagId}
      aria-label={EDITOR_NAME}
      className="dt-voice-target"
      href={href}
      style={box}
    />
  );
}

interface PointedProps {
  editorHref: string | null;
  element: VoiceElement;
}

function OutlineOver({
  editorHref,
  element,
  id,
  place,
}: PointedProps & { id: string; place: OutlinePlace }) {
  return (
    <>
      {editorHref !== null && (
        <OutlineLink box={place.box} href={editorHref} tagId={id} />
      )}
      <OutlineTag element={element} id={id} place={place} />
    </>
  );
}

function OpenableFigure({
  editorHref,
  element,
  figure,
}: PointedProps & { figure: ShotFigure }) {
  const [isOpen, setIsOpen] = useState(false);
  const viewRef = useRef<HTMLSpanElement>(null);
  const tagId = useId();
  const { height, width } = figure.shot;
  const place = outlinePlace(figure.plan, figure.shot);
  return (
    <>
      <div
        className="dt-voice-figure"
        style={{ width: `min(100%, calc(${FIT_HEIGHT} * ${width / height}))` }}
      >
        <ZoomButton
          figure={figure}
          isHidden={isOpen}
          onOpen={() => {
            setIsOpen(true);
          }}
          tagId={place === null ? undefined : tagId}
          target={place !== null && editorHref === null ? place.box : null}
          viewRef={viewRef}
        />
        {place !== null && (
          <OutlineOver
            editorHref={editorHref}
            element={element}
            id={tagId}
            place={place}
          />
        )}
      </div>
      {place === null && (
        <PointedLine editorHref={editorHref} element={element} />
      )}
      {isOpen && (
        <ShotViewer
          figure={figure}
          onClosed={() => {
            setIsOpen(false);
          }}
          source={viewRef}
        />
      )}
    </>
  );
}

// Without an outline to hover, the element is named in a line of its own.
function PointedLine({ editorHref, element }: PointedProps) {
  if (editorHref === null) {
    return (
      <p className="dt-voice-pointed">
        <ElementName element={element} />
      </p>
    );
  }
  return (
    <a className="dt-voice-pointed" href={editorHref} title={EDITOR_NAME}>
      <ElementName element={element} />
    </a>
  );
}

function LostShot({ onRetry }: { onRetry: () => void }) {
  return (
    <p className="dt-voice-hint dt-voice-shot-lost">
      {SHOT_LOST_TEXT}
      <button className="dt-voice-link" onClick={onRetry} type="button">
        {RETRY_NAME}
      </button>
    </p>
  );
}

export function FeedbackFigure({
  editor,
  moment,
  seed,
  voice,
}: {
  editor: EditorId | null;
  moment: VoiceMoment;
  seed: string;
  voice: Voice;
}) {
  const { isLost, retry, shot, url } = useShot(voice, moment.shotId);
  const { element } = moment;
  const editorHref = siteEditorUrl(editor, elementSite(element));
  if (!shot || isLost) {
    return (
      <>
        <PointedLine editorHref={editorHref} element={element} />
        {isLost && <LostShot onRetry={retry} />}
      </>
    );
  }
  return (
    <OpenableFigure
      editorHref={editorHref}
      element={element}
      figure={{
        plan: planFigure({ moment, seed, shot }),
        shot,
        url,
      }}
    />
  );
}
