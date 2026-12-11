import { Tooltip } from "@base-ui/react/tooltip";
import { use, useId, useRef, useState } from "react";

import type { FollowSetup } from "../../../protocol";
import { followCommand, shellFollowPrompt } from "../../../voice/follow-prompt";
import { glideIn } from "../../motion/height-glide";
import { BoltIcon, ChevronDownIcon } from "../../shell/icons";
import { PopupContainer } from "../../shell/portal/overlay-root";
import { CopyButton } from "../feedback/feedback-card";
import { type ReviewCopy, useReviewCopy } from "../feedback/use-review-copy";
import { ChoiceName } from "../view/settings/choice";
import type { Voice } from "../voice";
import { FollowContext, useFollowContext } from "./follow-context";

export const FOLLOW_GROUP_NAME = "Apply as you talk";
export const COPY_PROMPT_NAME = "Copy prompt";
export const FOLLOWING_NAME = "Agent following";
export const WAITING_NAME = "Waiting for your agent";
export const PREVIEW_NAME = "Preview";
export const PROMPT_PREVIEW_NAME = "Prompt";
export const FAST_NAME = "Fast";

const FAST_ABOUT =
  "Off, your agent gets each card once it is written. On, it gets what you say as soon as you say it.";
const FAST_TIP_GAP = 4;
const FAST_TIP_EDGE_MARGIN = 8;

export function PreviewText({ label, text }: { label: string; text: string }) {
  const id = useId();
  return (
    <figure className="dt-voice-follow-text">
      <figcaption id={id}>{label}</figcaption>
      <pre aria-labelledby={id}>{text}</pre>
    </figure>
  );
}

function PreviewToggle({
  isPreviewed,
  onToggle,
  previewId,
}: {
  isPreviewed: boolean;
  onToggle: () => void;
  previewId: string;
}) {
  return (
    <button
      aria-controls={previewId}
      aria-expanded={isPreviewed}
      className="dt-voice-link dt-voice-fold-toggle"
      onClick={onToggle}
      type="button"
    >
      <span>{PREVIEW_NAME}</span>
      <ChevronDownIcon />
    </button>
  );
}

function handingOut(copier: ReviewCopy, onCopied: () => void): ReviewCopy {
  return {
    ...copier,
    copy: async (request) => {
      await copier.copy(request);
      onCopied();
    },
  };
}

function FastToggle({ voice }: { voice: Voice }) {
  const { isFast } = voice.followed;
  const tipId = useId();
  const container = use(PopupContainer);
  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        aria-describedby={tipId}
        aria-pressed={isFast}
        className="dt-voice-follow-fast"
        closeOnClick={false}
        onClick={() => {
          voice.actions.setFollowFast(!isFast);
        }}
        type="button"
      >
        <BoltIcon />
        <span>{FAST_NAME}</span>
      </Tooltip.Trigger>
      <Tooltip.Portal container={container} keepMounted>
        <Tooltip.Positioner
          align="end"
          collisionPadding={FAST_TIP_EDGE_MARGIN}
          side="bottom"
          sideOffset={FAST_TIP_GAP}
        >
          <Tooltip.Popup className="dt-tip dt-info-tip" id={tipId}>
            {FAST_ABOUT}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

function FollowOffer({ setup, voice }: { setup: FollowSetup; voice: Voice }) {
  const previewId = useId();
  const [isPreviewed, setIsPreviewed] = useState(false);
  const [isHandedOut, setIsHandedOut] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const copier = handingOut(useReviewCopy(voice), () => {
    setIsHandedOut(true);
  });
  const [context, setContext] = useFollowContext();
  const prompt = shellFollowPrompt(followCommand(setup), context);
  return (
    <div className="dt-voice-follow" ref={ref}>
      <div className="dt-voice-follow-offer">
        <CopyButton
          copier={copier}
          label={COPY_PROMPT_NAME}
          request={{ format: () => prompt, items: [], key: "follow-prompt" }}
          variant="primary"
        />
        <PreviewToggle
          isPreviewed={isPreviewed}
          onToggle={() => {
            glideIn(ref, () => {
              setIsPreviewed(!isPreviewed);
            });
          }}
          previewId={previewId}
        />
      </div>
      {isHandedOut && (
        <p className="dt-voice-follow" data-state="waiting">
          <span aria-hidden="true" className="dt-voice-follow-dot" />
          {WAITING_NAME}
        </p>
      )}
      {isPreviewed && (
        <div className="dt-voice-follow-preview" id={previewId}>
          <FollowContext context={context} setContext={setContext} />
          <PreviewText label={PROMPT_PREVIEW_NAME} text={prompt} />
        </div>
      )}
    </div>
  );
}

function FollowState({ setup, voice }: { setup: FollowSetup; voice: Voice }) {
  if (!voice.followed.isFollowing) {
    return <FollowOffer setup={setup} voice={voice} />;
  }
  return (
    <p className="dt-voice-follow" data-state="following">
      <span aria-hidden="true" className="dt-voice-follow-dot" />
      {FOLLOWING_NAME}
    </p>
  );
}

export function FollowSection({
  setup,
  voice,
}: {
  setup: FollowSetup;
  voice: Voice;
}) {
  const nameId = useId();
  const tipId = useId();
  return (
    <div
      aria-describedby={tipId}
      aria-labelledby={nameId}
      className="dt-voice-choice dt-voice-follow-section"
      role="group"
    >
      <span className="dt-voice-follow-head">
        <ChoiceName
          about={
            <>
              Paste the prompt once in your coding agent’s chat. It makes each
              change while you talk, session after session.
            </>
          }
          labelId={nameId}
          name={FOLLOW_GROUP_NAME}
          tipId={tipId}
        />
        <FastToggle voice={voice} />
      </span>
      <FollowState setup={setup} voice={voice} />
    </div>
  );
}
