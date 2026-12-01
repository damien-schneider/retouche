import { useId, useRef, useState } from "react";

import type { FollowSetup } from "../../../protocol";
import { followCommand, shellFollowPrompt } from "../../../voice/follow-prompt";
import { glideIn } from "../../motion/height-glide";
import { ChevronDownIcon } from "../../shell/icons";
import { CopyButton } from "../feedback/feedback-card";
import type { ReviewCopy } from "../feedback/use-review-copy";
import { InfoTip } from "../view/settings/info-tip";
import type { Voice } from "../voice";
import type { FollowView } from "./use-follow";

export const FOLLOW_GROUP_NAME = "Apply as you talk";
export const COPY_PROMPT_NAME = "Copy prompt";
export const COPY_MCP_NAME = "Copy MCP command";
export const FOLLOWING_NAME = "Agent following";
export const PREVIEW_NAME = "Preview";
export const PROMPT_PREVIEW_NAME = "Prompt";
export const MCP_PREVIEW_NAME = "MCP command";

interface FollowTexts {
  mcp: string;
  prompt: string;
}

function followTexts(setup: FollowSetup): FollowTexts {
  return {
    mcp: followCommand(setup, "mcp"),
    prompt: shellFollowPrompt(followCommand(setup, "next")),
  };
}

export function PreviewText({
  copy,
  label,
  text,
}: {
  copy?: { copier: ReviewCopy; label: string };
  label: string;
  text: string;
}) {
  const id = useId();
  return (
    <figure className="dt-voice-follow-text">
      <figcaption id={id}>{label}</figcaption>
      <div className="dt-voice-follow-pre">
        <pre aria-labelledby={id}>{text}</pre>
        {copy && (
          <CopyButton
            copier={copy.copier}
            label={copy.label}
            request={{ format: () => text, items: [], key: copy.label }}
            variant="icon"
          />
        )}
      </div>
    </figure>
  );
}

function FollowCopies({
  copier,
  texts,
}: {
  copier: ReviewCopy;
  texts: FollowTexts;
}) {
  return (
    <>
      <CopyButton
        copier={copier}
        label={COPY_PROMPT_NAME}
        request={{
          format: () => texts.prompt,
          items: [],
          key: "follow-prompt",
        }}
      />
      <CopyButton
        copier={copier}
        label={COPY_MCP_NAME}
        request={{ format: () => texts.mcp, items: [], key: "follow-mcp" }}
        variant="link"
      />
    </>
  );
}

function FollowTitle({ tipId, titleId }: { tipId: string; titleId: string }) {
  return (
    <span className="dt-voice-choice-head">
      <span id={titleId}>{FOLLOW_GROUP_NAME}</span>
      <InfoTip about={FOLLOW_GROUP_NAME} id={tipId}>
        Hands each card to your coding agent while you talk.
      </InfoTip>
    </span>
  );
}

function FollowOffer({
  copier,
  setup,
}: {
  copier: ReviewCopy;
  setup: FollowSetup;
}) {
  const titleId = useId();
  const tipId = useId();
  const previewId = useId();
  const [isPreviewed, setIsPreviewed] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const texts = followTexts(setup);
  return (
    <div
      aria-describedby={tipId}
      aria-labelledby={titleId}
      className="dt-voice-follow"
      ref={ref}
      role="group"
    >
      <FollowTitle tipId={tipId} titleId={titleId} />
      <div className="dt-voice-follow-offer">
        <FollowCopies copier={copier} texts={texts} />
        <button
          aria-controls={previewId}
          aria-expanded={isPreviewed}
          className="dt-voice-link dt-voice-fold-toggle"
          onClick={() => {
            glideIn(ref, () => {
              setIsPreviewed(!isPreviewed);
            });
          }}
          type="button"
        >
          <span>{PREVIEW_NAME}</span>
          <ChevronDownIcon />
        </button>
      </div>
      {isPreviewed && (
        <div className="dt-voice-follow-preview" id={previewId}>
          <PreviewText label={PROMPT_PREVIEW_NAME} text={texts.prompt} />
          <PreviewText label={MCP_PREVIEW_NAME} text={texts.mcp} />
        </div>
      )}
    </div>
  );
}

export function FollowRow({
  copier,
  follow,
  voice,
}: {
  copier: ReviewCopy;
  follow: FollowView;
  voice: Voice;
}) {
  if (voice.follow === null) {
    return null;
  }
  if (!follow.isFollowing) {
    return <FollowOffer copier={copier} setup={voice.follow} />;
  }
  return (
    <p className="dt-voice-follow" data-state="following">
      <span aria-hidden="true" className="dt-voice-follow-dot" />
      {FOLLOWING_NAME}
    </p>
  );
}
