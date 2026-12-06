import { useEffect, useRef, useState } from "react";

import type { VoiceMoment } from "../../../../protocol";
import { isLanding } from "../../view/run/card-landing";
import type { Voice } from "../../voice";
import { type DevelopEnd, developInto } from "./develop/develop-loop";
import { type FigureFocus, focusOf, planFigure } from "./figure-geometry";
import { type ShotFigure, ShotPicture, ShotViewer } from "./shot-viewer";

export const FULL_SCREEN_NAME = "Show the screenshot full screen";
const FIT_HEIGHT = "min(56vh, 400px)";

type Develop = "deciding" | "developing" | DevelopEnd;

function useDevelop(url: string | undefined) {
  const viewRef = useRef<HTMLSpanElement>(null);
  const [develop, setDevelop] = useState<Develop>(
    url === undefined ? "developing" : "deciding"
  );
  // The card marks itself as landing from a draft after this figure mounts.
  useEffect(() => {
    if (develop === "deciding" && viewRef.current) {
      setDevelop(isLanding(viewRef.current) ? "developing" : "plain");
    }
  }, [develop]);
  return { develop, onEnd: setDevelop, viewRef };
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

function OpenableFigure({ figure }: { figure: ShotFigure }) {
  const [isOpen, setIsOpen] = useState(false);
  const { develop, onEnd, viewRef } = useDevelop(figure.url);
  const { height, width } = figure.shot;
  const focus = focusOf(figure.plan, figure.shot);
  const viewStyle = {
    "--focus-x": `${focus.x * 100}%`,
    "--focus-y": `${focus.y * 100}%`,
    aspectRatio: `${width} / ${height}`,
  } satisfies Record<string, string>;
  return (
    <>
      <button
        aria-haspopup="dialog"
        aria-label={FULL_SCREEN_NAME}
        className="dt-voice-figure"
        onClick={() => {
          setIsOpen(true);
        }}
        style={{ width: `min(100%, calc(${FIT_HEIGHT} * ${width / height}))` }}
        type="button"
      >
        <span
          className="dt-voice-view"
          data-develop={develop}
          data-hidden={isOpen}
          ref={viewRef}
          style={viewStyle}
        >
          <ShotPicture figure={figure} />
          {develop === "developing" && figure.url !== undefined && (
            <DevelopCanvas focus={focus} onEnd={onEnd} url={figure.url} />
          )}
        </span>
      </button>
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

export function FeedbackFigure({
  moment,
  seed,
  voice,
}: {
  moment: VoiceMoment;
  seed: string;
  voice: Voice;
}) {
  const shot = voice.session?.shots.find(({ id }) => id === moment.shotId);
  const url = shot && voice.shotUrls.get(shot.id);
  const missingShot = shot && url === undefined ? shot.id : null;
  const { loadShot } = voice.actions;

  useEffect(() => {
    if (missingShot !== null) {
      void loadShot(missingShot);
    }
  }, [loadShot, missingShot]);

  if (!shot) {
    return null;
  }
  return (
    <OpenableFigure
      figure={{
        plan: planFigure({ rect: moment.rect, seed, shot }),
        shot,
        url,
      }}
    />
  );
}
