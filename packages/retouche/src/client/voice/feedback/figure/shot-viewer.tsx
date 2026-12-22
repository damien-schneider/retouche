import { type RefObject, useLayoutEffect, useRef, useState } from "react";

import { morphFrom, morphTo } from "../../../motion/morph";
import { CloseIcon } from "../../../shell/icons";
import { dismissOnEscape } from "../../../shell/info-tip";
import {
  arrowTransform,
  type FigurePlan,
  MARK_STROKES,
  type ShotSize,
} from "./figure-geometry";

export const SHOT_NAME = "Screenshot";
export const CLOSE_SHOT_NAME = "Close the screenshot";

export interface ShotFigure {
  plan: FigurePlan;
  shot: ShotSize;
  url: string | undefined;
}

// Strokes in the shot's own units: the marks scale with the picture, as in the copied figure,
// and their dashes measure the drawn path, which a non-scaling stroke breaks.
function FigureMarks({ figure }: { figure: ShotFigure }) {
  const { plan, shot } = figure;
  const { arrow, path, stroke } = plan;
  return (
    <svg
      aria-hidden="true"
      preserveAspectRatio="none"
      viewBox={`0 0 ${shot.width} ${shot.height}`}
    >
      <path
        className="dt-voice-mark"
        d={path}
        pathLength={1}
        strokeWidth={stroke * MARK_STROKES.outline}
      />
      {arrow && (
        <path
          className="dt-voice-arrow"
          d={arrow.path}
          pathLength={1}
          strokeWidth={stroke * MARK_STROKES.arrow}
          transform={arrowTransform(arrow)}
        />
      )}
    </svg>
  );
}

export function ShotPicture({ figure }: { figure: ShotFigure }) {
  return (
    <span className="dt-voice-shot">
      {figure.url === undefined ? (
        <span className="dt-voice-shot-wait" />
      ) : (
        <img alt="" draggable={false} src={figure.url} />
      )}
      <FigureMarks figure={figure} />
    </span>
  );
}

function useShotMorph(source: RefObject<HTMLElement | null>) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const frameRef = useRef<HTMLSpanElement>(null);
  const [isClosing, setIsClosing] = useState(false);

  useLayoutEffect(() => {
    const frame = frameRef.current;
    dialogRef.current?.showModal();
    if (frame && source.current) {
      morphFrom(frame, source.current.getBoundingClientRect());
    }
  }, [source]);

  const morphBack = async () => {
    const frame = frameRef.current;
    if (frame && source.current) {
      await morphTo(frame, source.current.getBoundingClientRect());
    }
    dialogRef.current?.close();
  };
  const close = () => {
    setIsClosing(true);
    void morphBack();
  };
  const bindDialog = (dialog: HTMLDialogElement | null) => {
    dialogRef.current = dialog;
    return dismissOnEscape(close)(dialog);
  };
  return { bindDialog, close, frameRef, isClosing };
}

// The dialog's first button, so it takes the focus the dialog gives on open.
function CloseShot({ onClose }: { onClose: () => void }) {
  return (
    <button
      aria-label={CLOSE_SHOT_NAME}
      className="dt-shot-viewer-close"
      onClick={onClose}
      type="button"
    >
      <CloseIcon />
    </button>
  );
}

export function ShotViewer({
  figure,
  onClosed,
  source,
}: {
  figure: ShotFigure;
  onClosed: () => void;
  source: RefObject<HTMLElement | null>;
}) {
  const { bindDialog, close, frameRef, isClosing } = useShotMorph(source);
  const { height, width } = figure.shot;
  return (
    <dialog
      aria-label={SHOT_NAME}
      className="dt-shot-viewer"
      data-closing={isClosing}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClose={onClosed}
      ref={bindDialog}
    >
      <span
        className="dt-shot-viewer-frame"
        ref={frameRef}
        style={{
          aspectRatio: `${width} / ${height}`,
          width: `min(100%, calc((100dvh - 48px) * ${width / height}))`,
        }}
      >
        <ShotPicture figure={figure} />
        <CloseShot onClose={close} />
      </span>
      {/* A click anywhere around the picture closes it too; the button above is its named twin. */}
      <button
        aria-hidden="true"
        className="dt-shot-viewer-hit"
        onClick={close}
        tabIndex={-1}
        type="button"
      />
    </dialog>
  );
}
