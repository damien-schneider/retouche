import { useRef, useState } from "react";

import { LIVE_KEEP_DAYS } from "../../../../live/live-protocol";
import type { VoiceMoment, VoiceSession } from "../../../../protocol";
import { type PassageItem, reviewItems } from "../../../../voice/review-items";
import { planFigure } from "../../../voice/feedback/figure/figure-geometry";
import { PointedElement } from "../../../voice/feedback/figure/pointed-element";
import { ShotViewer } from "../../../voice/feedback/figure/shot-viewer";
import {
  type ShotSource,
  useShot,
} from "../../../voice/feedback/figure/use-shot";
import type { Live } from "../../live";
import { useShotUrls } from "./use-shot-urls";

export const SAID_NAME = "What you said";

export function FirstUse({
  isFirst,
  isSentToSite,
}: {
  isFirst: boolean;
  isSentToSite: boolean;
}) {
  return (
    <div className="dt-live-intro">
      <p>
        Press Record, point at something on this page, and say what to change.
      </p>
      {isFirst && (
        <p className="dt-voice-note">
          {isSentToSite
            ? `It records your voice as text and takes screenshots of the page, leaving out what’s typed in fields. It goes to this site’s team as you talk, and stays in this browser for ${LIVE_KEEP_DAYS} days.`
            : `It records your voice as text and takes screenshots of the page, leaving out what’s typed in fields. It stays in this browser for ${LIVE_KEEP_DAYS} days unless you send it.`}
        </p>
      )}
    </div>
  );
}

function PointedShot({
  moment,
  shots,
}: {
  moment: VoiceMoment;
  shots: ShotSource;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [isZoomed, setIsZoomed] = useState(false);
  const { shot, url } = useShot(shots, moment.shotId);
  const element = <PointedElement moment={moment} shot={shot} url={url} />;
  if (shot === undefined || url === undefined) {
    return <span className="dt-voice-attachment">{element}</span>;
  }
  return (
    <>
      <button
        aria-haspopup="dialog"
        className="dt-voice-attachment"
        onClick={() => {
          setIsZoomed(true);
        }}
        ref={buttonRef}
        type="button"
      >
        {element}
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

function saidPassages(session: VoiceSession | null): PassageItem[] {
  return session === null
    ? []
    : reviewItems(session).filter((item) => item.kind === "passage");
}

function showInBody(item: HTMLElement | null): void {
  item?.scrollIntoView({ block: "nearest" });
}

function nothingHeard(language: string | null): string {
  return language === null
    ? "Nothing was heard. Check that the right microphone is on, then record again."
    : "Nothing was heard. Check that the right microphone is on and that the language below is the one you speak, then record again.";
}

export function OpenRecording({ live }: { live: Live }) {
  const { actions, isSettling, language, session } = live;
  const { loadShot, shotUrls } = useShotUrls(actions.loadShot);
  const shots: ShotSource = { actions: { loadShot }, session, shotUrls };
  const passages = saidPassages(session);
  if (passages.length === 0 && !isSettling) {
    return <p className="dt-live-intro">{nothingHeard(language)}</p>;
  }
  return (
    <section aria-label={SAID_NAME} className="dt-live-recording">
      <ol className="dt-live-passages">
        {passages.map((passage, index) => (
          <li
            key={passage.id}
            // The newest words are the ones to check, below however many came before.
            ref={index === passages.length - 1 ? showInBody : undefined}
          >
            <p className="dt-live-said">{passage.quote}</p>
            {passage.pointed.map((moment) => (
              <PointedShot key={moment.id} moment={moment} shots={shots} />
            ))}
          </li>
        ))}
      </ol>
      {isSettling && (
        <p className="dt-voice-note" role="status">
          <span className="dt-voice-shimmer">
            Writing down your last words…
          </span>
        </p>
      )}
    </section>
  );
}
