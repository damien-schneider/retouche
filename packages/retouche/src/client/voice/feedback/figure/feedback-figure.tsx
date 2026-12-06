import { useEffect, useRef, useState } from "react";

import type { VoiceMoment } from "../../../../protocol";
import type { Voice } from "../../voice";
import { focusOf, planFigure } from "./figure-geometry";
import { type ShotFigure, ShotPicture, ShotViewer } from "./shot-viewer";

export const FULL_SCREEN_NAME = "Show the screenshot full screen";
const FIT_HEIGHT = "min(56vh, 400px)";

function OpenableFigure({ figure }: { figure: ShotFigure }) {
  const [isOpen, setIsOpen] = useState(false);
  const viewRef = useRef<HTMLSpanElement>(null);
  const { height, width } = figure.shot;
  const focus = focusOf(figure.plan, figure.shot);
  const viewStyle = {
    "--focus-scale": String(focus.scale),
    "--focus-x": focus.x,
    "--focus-y": focus.y,
    aspectRatio: `${width} / ${height}`,
    maxWidth: `calc(${FIT_HEIGHT} * ${width / height})`,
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
        type="button"
      >
        <span
          className="dt-voice-view"
          data-hidden={isOpen}
          ref={viewRef}
          style={viewStyle}
        >
          <ShotPicture figure={figure} />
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
