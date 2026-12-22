import { type ReactNode, useLayoutEffect, useRef } from "react";

import { presence } from "../motion/presence";
import { claimLostFocus } from "../shell/focused-element";
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronUpIcon,
  CloseIcon,
} from "../shell/icons";

export interface Stepper {
  index: number;
  onStep: (delta: number) => void;
  total: number;
}

export const BACK_TO_OVERRIDES_NAME = "Back to overrides";

export interface Crumb {
  back: { name: string; onBack: () => void } | null;
  isError: boolean;
  stepper: Stepper | null;
  // Each tab has its own crumb: switching tabs fades one out and the other in, instead of sliding the new title past the old back button.
  tab: "review" | "session";
  title: ReactNode;
  tools: ReactNode;
}

function InspectorSteps({ index, onStep, total }: Stepper) {
  return (
    <div className="dt-stepper" ref={presence}>
      <span className="dt-stepper-at">
        {index + 1}/{total}
      </span>
      <button
        aria-label="Previous override"
        className="icon-btn"
        disabled={total < 2}
        onClick={() => {
          onStep(-1);
        }}
        title="Previous override (K)"
        type="button"
      >
        <ChevronUpIcon />
      </button>
      <button
        aria-label="Next override"
        className="icon-btn"
        disabled={total < 2}
        onClick={() => {
          onStep(1);
        }}
        title="Next override (J)"
        type="button"
      >
        <ChevronDownIcon />
      </button>
    </div>
  );
}

function useTitleAfterBack(hasBack: boolean) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const hadBack = useRef(hasBack);

  useLayoutEffect(() => {
    if (hadBack.current && !hasBack) {
      claimLostFocus(titleRef.current);
    }
    hadBack.current = hasBack;
  }, [hasBack]);

  return titleRef;
}

function PanelCrumb({ back, isError, stepper, title, tools }: Crumb) {
  const titleRef = useTitleAfterBack(back !== null);
  return (
    <div className="dt-crumb" data-nested={back !== null} ref={presence}>
      <div className="dt-crumb-trail">
        {back && (
          <button
            aria-label={back.name}
            className="dt-back"
            onClick={back.onBack}
            ref={presence}
            title={`${back.name} (Esc)`}
            type="button"
          >
            <ChevronLeftIcon />
          </button>
        )}
        <h2
          className="dt-title"
          data-tone={isError ? "error" : undefined}
          ref={titleRef}
          tabIndex={-1}
        >
          {title}
        </h2>
      </div>
      {stepper && <InspectorSteps {...stepper} />}
      {tools}
    </div>
  );
}

export function PanelHead({
  crumb,
  onClose,
  start,
  tools,
}: {
  crumb: Crumb;
  onClose: () => void;
  start: ReactNode;
  tools: ReactNode;
}) {
  return (
    <>
      <div className="dt-head-start">{start}</div>
      <div className="dt-island dt-well">{tools}</div>
      <button
        aria-label="Close Retouche panel"
        className="icon-btn dt-close"
        onClick={onClose}
        title="Close (Esc)"
        type="button"
      >
        <CloseIcon />
      </button>
      <PanelCrumb key={crumb.tab} {...crumb} />
    </>
  );
}
