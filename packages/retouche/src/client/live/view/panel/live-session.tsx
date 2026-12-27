import {
  type PassageItem,
  conversationItems,
} from "../../../../voice/review-items";
import { sessionMarkdown } from "../../../../voice/voice-markdown";
import { presence } from "../../../motion/presence";
import {
  COPY_ALL_NAME,
  CopyButton,
} from "../../../voice/feedback/copy/copy-button";
import {
  type Copier,
  useCopier,
} from "../../../voice/feedback/copy/use-copier";
import { PassageCard } from "../../../voice/feedback/passage/passage-card";
import { VoiceRecording } from "../../../voice/view/live/voice-recording";
import {
  CONVERSATION_NAME,
  SessionFrame,
} from "../../../voice/view/session-frame";
import { showsStart, VoiceStart } from "../../../voice/view/start/voice-start";
import { PHASE_TRAITS } from "../../../voice/voice";
import type { Live } from "../../live";
import { liveKeeps, StartNote } from "./live-keeps";
import { UploadStatus } from "./upload-status";

const SETTLING_TEXT = "Writing down your last words…";

function saidIn({ session }: Live): PassageItem[] {
  return session === null
    ? []
    : conversationItems(session).filter((item) => item.kind === "passage");
}

function CopySession({
  copier,
  items,
  live: { session },
}: {
  copier: Copier;
  items: PassageItem[];
  live: Live;
}) {
  return session === null || items.length === 0 ? null : (
    <CopyButton
      copier={copier}
      label={COPY_ALL_NAME}
      request={{
        format: (copied) => sessionMarkdown(session, copied),
        items,
        key: "all",
      }}
      variant="floating"
    />
  );
}

/** What is being said, or the last words on their way once the recording stopped. */
function SessionTail({ live }: { live: Live }) {
  if (PHASE_TRAITS[live.phase].isUnderway) {
    return <VoiceRecording voice={live} />;
  }
  return live.isSettling ? (
    <p className="dt-voice-note">
      <span className="dt-voice-shimmer">{SETTLING_TEXT}</span>
    </p>
  ) : null;
}

function Said({
  copier,
  items,
  live,
}: {
  copier: Copier;
  items: PassageItem[];
  live: Live;
}) {
  const showsPage = new Set(items.map(({ page }) => page)).size > 1;
  const hasTail = PHASE_TRAITS[live.phase].isUnderway || live.isSettling;
  return (
    <ol aria-label={CONVERSATION_NAME} className="dt-voice-list">
      {items.map((item, index) => (
        <li key={item.id} ref={presence}>
          <PassageCard
            copier={copier}
            editor={null}
            isUnderstanding={false}
            item={item}
            number={index + 1}
            shots={live}
            showsPage={showsPage}
          />
        </li>
      ))}
      {hasTail && (
        <li ref={presence}>
          <SessionTail live={live} />
        </li>
      )}
    </ol>
  );
}

function SessionUpload({ live }: { live: Live }) {
  const { actions, phase, upload } = live;
  return upload === null || PHASE_TRAITS[phase].isUnderway ? null : (
    <UploadStatus onRetry={actions.retry} upload={upload} />
  );
}

export function LiveSession({
  canWrite,
  isSentToSite,
  live,
}: {
  canWrite: boolean;
  isSentToSite: boolean;
  live: Live;
}) {
  const copier = useCopier(({ format, items }) => format(items));
  const items = saidIn(live);
  const ways = { canRecord: !live.isBlocked, canWrite };
  return (
    <SessionFrame
      copy={<CopySession copier={copier} items={items} live={live} />}
      news={live.isSettling ? SETTLING_TEXT : ""}
      phase={live.phase}
      start={
        showsStart(live) && !live.isSettling ? (
          <VoiceStart
            keeps={liveKeeps(ways, isSentToSite)}
            note={<StartNote live={live} ways={ways} />}
          />
        ) : null
      }
    >
      <Said copier={copier} items={items} live={live} />
      {items.length > 0 && <SessionUpload live={live} />}
    </SessionFrame>
  );
}
