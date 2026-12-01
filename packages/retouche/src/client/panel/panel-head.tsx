import type { ReactNode } from "react";

import { presence } from "../motion/presence";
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

function PanelCrumb({ back, isError, stepper, title, tools }: Crumb) {
  return (
    <div className="dt-crumb" data-nested={back !== null}>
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
      <div className="dt-island">{tools}</div>
      <button
        aria-label="Close Retouche panel"
        className="icon-btn dt-close"
        onClick={onClose}
        title="Close (Esc)"
        type="button"
      >
        <CloseIcon />
      </button>
      <PanelCrumb {...crumb} />
    </>
  );
}
