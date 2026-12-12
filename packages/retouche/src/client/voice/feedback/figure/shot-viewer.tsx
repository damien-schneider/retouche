import { type RefObject, useLayoutEffect, useRef, useState } from "react";

import { morphFrom, morphTo } from "../../../motion/morph";
import { CloseIcon } from "../../../shell/icons";
import { dismissOnEscape } from "../../../shell/info-tip";
import {
  ARROW_STROKES,
  type FigurePlan,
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
  const { arrow, outline, stroke } = plan;
  const halo = stroke * ARROW_STROKES.halo;
  const ink = stroke * ARROW_STROKES.ink;
  return (
    <svg
      aria-hidden="true"
      preserveAspectRatio="none"
      viewBox={`0 0 ${shot.width} ${shot.height}`}
    >
      <rect
        className="dt-voice-mark"
        height={outline.height}
        pathLength={1}
        rx={outline.radius}
        strokeWidth={stroke}
        width={outline.width}
        x={outline.x}
        y={outline.y}
      />
      {arrow && (
        <g
          className="dt-voice-arrow"
          transform={`translate(${arrow.x} ${arrow.y}) scale(${arrow.aimX} ${arrow.aimY})`}
        >
          <path
            d={arrow.shaft}
            data-halo="true"
            pathLength={1}
            strokeWidth={halo}
          />
          <path
            d={arrow.head}
            data-halo="true"
            pathLength={1}
            strokeWidth={halo}
          />
          <path d={arrow.shaft} pathLength={1} strokeWidth={ink} />
          <path d={arrow.head} pathLength={1} strokeWidth={ink} />
        </g>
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
      <button
        aria-label={CLOSE_SHOT_NAME}
        className="dt-shot-viewer-hit"
        onClick={close}
        type="button"
      >
        <span className="dt-shot-viewer-close">
          <CloseIcon />
        </span>
      </button>
      <span
        className="dt-shot-viewer-frame"
        ref={frameRef}
        style={{
          aspectRatio: `${width} / ${height}`,
          width: `min(100%, calc((100dvh - 48px) * ${width / height}))`,
        }}
      >
        <ShotPicture figure={figure} />
      </span>
    </dialog>
  );
}
