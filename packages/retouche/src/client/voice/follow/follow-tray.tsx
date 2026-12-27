import { Tooltip } from "@base-ui/react/tooltip";
import { type ReactNode, use, useId, useRef, useState } from "react";

import type { FollowSetup, ListedAgent } from "../../../protocol";
import { followCommand, shellFollowPrompt } from "../../../voice/follow-prompt";
import { glideIn } from "../../motion/height-glide";
import { BoltIcon, ChevronDownIcon } from "../../shell/icons";
import { PopupContainer } from "../../shell/portal/overlay-root";
import { useEditAgent } from "../edits/edit-agent";
import {
  EditOutcome,
  EditorChoice,
  LiveLine,
  StartButton,
  startableAgent,
} from "../edits/edit-section";
import { CopyButton } from "../feedback/copy/copy-button";
import type { Copier } from "../feedback/copy/use-copier";
import { useReviewCopy } from "../feedback/copy/use-review-copy";
import { ChoiceName } from "../view/settings/choice";
import type { Voice } from "../voice";
import { FollowContext, useFollowContext } from "./follow-context";

const FOLLOW_GROUP_NAME = "Apply as you talk";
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

function handingOut(copier: Copier, onCopied: () => void): Copier {
  return {
    ...copier,
    copy: async (request) => {
      const isCopied = await copier.copy(request);
      if (isCopied) {
        onCopied();
      }
      return isCopied;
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

interface FollowProps {
  // Retouche's own edit run, offered before the prompt for your own chat.
  lead: ReactNode;
  setup: FollowSetup;
  voice: Voice;
}

function FollowOffer({ lead, setup, voice }: FollowProps) {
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
        {lead}
        <CopyButton
          copier={copier}
          label={COPY_PROMPT_NAME}
          request={{ format: () => prompt, items: [], key: "follow-prompt" }}
          variant={lead === null ? "primary" : undefined}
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

function FollowState({ lead, setup, voice }: FollowProps) {
  if (!voice.followed.isFollowing) {
    return <FollowOffer lead={lead} setup={setup} voice={voice} />;
  }
  return (
    <p className="dt-voice-follow" data-state="following">
      <span aria-hidden="true" className="dt-voice-follow-dot" />
      {FOLLOWING_NAME}
    </p>
  );
}

function EditBody({
  agents,
  setup,
  voice,
}: {
  agents: ListedAgent[];
  setup: FollowSetup;
  voice: Voice;
}) {
  const editAgent = useEditAgent(agents);
  const { edits } = voice;
  const { run } = edits;
  const agent = startableAgent(editAgent);
  const lead = agent && (
    <StartButton agent={agent} editAgent={editAgent} edits={edits} />
  );
  return (
    <>
      <EditorChoice editAgent={editAgent} voice={voice} />
      {run.kind === "live" ? (
        <LiveLine run={run} voice={voice} />
      ) : (
        <FollowState lead={lead} setup={setup} voice={voice} />
      )}
      <EditOutcome edits={edits} />
    </>
  );
}

function FollowAbout({ isEditing }: { isEditing: boolean }) {
  return isEditing ? (
    <>
      Start editing runs your agent here, and it changes the code as you talk.
      To use your own chat instead, paste the prompt there.
    </>
  ) : (
    <>
      Paste the prompt once in your coding agent’s chat. It makes each change
      while you talk, session after session.
    </>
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
  const { agents } = voice;
  // Until the route lists the agents, there is no editor to offer yet.
  const isEditing = voice.edits.run.kind !== "off" && agents !== null;
  return (
    <div
      aria-describedby={tipId}
      aria-labelledby={nameId}
      className="dt-voice-choice dt-voice-follow-section"
      role="group"
    >
      <span className="dt-voice-follow-head">
        <ChoiceName
          about={<FollowAbout isEditing={isEditing} />}
          labelId={nameId}
          name={FOLLOW_GROUP_NAME}
          tipId={tipId}
        />
        <FastToggle voice={voice} />
      </span>
      {isEditing ? (
        <EditBody agents={agents} setup={setup} voice={voice} />
      ) : (
        <FollowState lead={null} setup={setup} voice={voice} />
      )}
    </div>
  );
}
