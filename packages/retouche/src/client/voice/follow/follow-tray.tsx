import { useId, useRef, useState } from "react";

import type { FollowSetup } from "../../../protocol";
import { followCommand, shellFollowPrompt } from "../../../voice/follow-prompt";
import { glideIn } from "../../motion/height-glide";
import { ChevronDownIcon } from "../../shell/icons";
import { CopyButton } from "../feedback/feedback-card";
import { type ReviewCopy, useReviewCopy } from "../feedback/use-review-copy";
import { Choice, type ChoiceOption } from "../view/settings/choice";
import type { Voice } from "../voice";
import { FollowContext, useFollowContext } from "./follow-context";

export const FOLLOW_GROUP_NAME = "Apply as you talk";
export const COPY_PROMPT_NAME = "Copy prompt";
export const FOLLOWING_NAME = "Agent following";
export const WAITING_NAME = "Waiting for your agent";
export const PREVIEW_NAME = "Preview";
export const PROMPT_PREVIEW_NAME = "Prompt";
export const FAST_GROUP_NAME = "Your agent gets";
export const CARDS_NAME = "Cards";
export const FAST_NAME = "Fast";

const SPEEDS: ChoiceOption<boolean>[] = [
  { label: CARDS_NAME, value: false },
  { label: FAST_NAME, value: true },
];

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

function FastChoice({ voice }: { voice: Voice }) {
  return (
    <Choice
      about="Fast hands your agent what you say as soon as you say it, without waiting for the written card. Good for quick explorations."
      name={FAST_GROUP_NAME}
      onPick={voice.actions.setFollowFast}
      options={SPEEDS}
      value={voice.followed.isFast}
    />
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
      <p className="dt-voice-follow-lead">
        Paste the prompt once in your coding agent’s chat. It makes each change
        while you talk, session after session.
      </p>
      <FollowContext context={context} setContext={setContext} />
      <FastChoice voice={voice} />
      <div className="dt-voice-follow-offer">
        <CopyButton
          copier={copier}
          label={COPY_PROMPT_NAME}
          request={{ format: () => prompt, items: [], key: "follow-prompt" }}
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
        <div id={previewId}>
          <PreviewText label={PROMPT_PREVIEW_NAME} text={prompt} />
        </div>
      )}
    </div>
  );
}

export function FollowTray({
  setup,
  voice,
}: {
  setup: FollowSetup;
  voice: Voice;
}) {
  if (!voice.followed.isFollowing) {
    return <FollowOffer setup={setup} voice={voice} />;
  }
  return (
    <div className="dt-voice-follow">
      <p className="dt-voice-follow" data-state="following">
        <span aria-hidden="true" className="dt-voice-follow-dot" />
        {FOLLOWING_NAME}
      </p>
      <FastChoice voice={voice} />
    </div>
  );
}

export function FollowSection({
  setup,
  voice,
}: {
  setup: FollowSetup;
  voice: Voice;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="dt-voice-follow-section">
      <h3 className="dt-head-tray-title" id={headingId}>
        {FOLLOW_GROUP_NAME}
      </h3>
      <FollowTray setup={setup} voice={voice} />
    </section>
  );
}
