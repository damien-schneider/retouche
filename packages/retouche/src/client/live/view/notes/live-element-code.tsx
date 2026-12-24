import { type ReactNode, useEffect, useRef, useState } from "react";

import type { LiveCode, LiveCodePlace } from "../../../../live/live-protocol";
import { SourcePath } from "../../../code/source-path";
import { type CodeMarks, readExcerpt } from "../../../code/source-reading";
import { SourceView } from "../../../code/source-view";
import { glideIn } from "../../../motion/height-glide";
import { CallSiteIcon, ComponentIcon } from "../../../shell/icons";
import type { LiveActions } from "../../live";

export const CODE_NAME = "Code";
export const AROUND_NAME = "Code around it";
export const OWN_NAME = "This element";

const UNMARKED: CodeMarks = { change: "added", scope: "element", tokens: [] };

type CodeState = LiveCode | "failed" | "loading";

/** The element is the same for as long as the component lives. */
function useLiveCode(
  element: Element,
  readCode: LiveActions["readCode"]
): CodeState {
  const [state, setState] = useState<CodeState>("loading");
  useEffect(() => {
    const reading = new AbortController();
    const read = async (): Promise<void> => {
      const answer = await readCode(element, reading.signal).catch(
        () => "failed" as const
      );
      if (!reading.signal.aborted) {
        setState(answer);
      }
    };
    void read();
    return () => {
      reading.abort();
    };
  }, [element, readCode]);
  return state;
}

function CodeStep({
  isAround,
  onStep,
}: {
  isAround: boolean;
  onStep: () => void;
}) {
  return (
    <button className="dt-site-step" onClick={onStep} type="button">
      {isAround ? <ComponentIcon /> : <CallSiteIcon />}
      <span>{isAround ? OWN_NAME : AROUND_NAME}</span>
    </button>
  );
}

function PlaceCode({ place, step }: { place: LiveCodePlace; step: ReactNode }) {
  const { component, isCut, line, path } = place;
  return (
    <>
      <div className="dt-element-code-head">
        {component !== null && <strong>{component}</strong>}
        <SourcePath line={line} path={path} />
        {step}
      </div>
      <SourceView
        key={`${path}:${line}`}
        marks={UNMARKED}
        reading={readExcerpt(place)}
      />
      {isCut && (
        <p className="dt-live-code-note">
          Only the start of this element is shown.
        </p>
      )}
    </>
  );
}

function FoundCode({
  around,
  isHidden,
  own,
}: {
  around: LiveCodePlace | null;
  isHidden: boolean;
  own: LiveCodePlace | null;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const [isAround, setIsAround] = useState(own === null);
  const place = isAround ? around : own;
  const toggle = () => {
    glideIn(sectionRef, () => {
      setIsAround(!isAround);
    });
  };
  return (
    <section
      aria-label={CODE_NAME}
      className="dt-live-code"
      hidden={isHidden}
      ref={sectionRef}
    >
      {own === null && (
        <p className="dt-live-code-note">
          {around === null
            ? "No code found for this element. If the site was just updated, reload the page."
            : "No code found for this element itself. This is the code around it."}
        </p>
      )}
      {place && (
        <PlaceCode
          place={place}
          step={
            own !== null &&
            around !== null && <CodeStep isAround={isAround} onStep={toggle} />
          }
        />
      )}
    </section>
  );
}

/** The source of the element, where the app's route gives it. Nothing where it doesn't. */
export function LiveElementCode({
  element,
  isHidden,
  readCode,
}: {
  element: Element;
  isHidden: boolean;
  readCode: LiveActions["readCode"];
}) {
  const code = useLiveCode(element, readCode);
  if (code === "failed") {
    return (
      <p className="dt-live-code-note" hidden={isHidden} role="status">
        The code couldn’t be loaded. Click the element again to retry.
      </p>
    );
  }
  if (code === "loading" || code.places === null) {
    return null;
  }
  const [own = null, around = null] = code.places;
  return <FoundCode around={around} isHidden={isHidden} own={own} />;
}
