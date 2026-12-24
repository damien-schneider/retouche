import { useId } from "react";

import { claimLostFocus } from "../../../shell/focused-element";
import { CloseIcon, MicIcon } from "../../../shell/icons";
import { LanguageSelect } from "../../../voice/view/settings/language-select";
import { closesOnEscape } from "../../../voice/view/tray-dismiss";
import type { Live } from "../../live";
import { LiveProblemNote } from "../live-problem";
import { AgentSection } from "./agent/agent-section";
import { DownloadButton } from "./download-button";
import { FirstUse, OpenRecording } from "./open-recording";
import { SavedRecordings } from "./saved-recordings";
import { UploadStatus } from "./upload-status";

export const PANEL_NAME = "Retouche";
export const CLOSE_NAME = "Close";
export const RECORD_NAME = "Record";
export const RECORD_MORE_NAME = "Record more";
export const NEW_RECORDING_NAME = "New recording";

/** The open recording's id once this browser has stored it: before that, there is no file to hand over. */
function storedId({ session }: Live): string | null {
  return session === null || session.id === "" ? null : session.id;
}

// A recording that failed before it heard anything has nothing to show: its problem says why.
function hasRecording({ isSettling, problem, session }: Live): boolean {
  if (isSettling) {
    return true;
  }
  return session !== null && (session.passages.length > 0 || problem === null);
}

function hasWords({ session }: Live): boolean {
  return session !== null && session.passages.length > 0;
}

function RecordingOrIntro({
  isSentToSite,
  live,
}: {
  isSentToSite: boolean;
  live: Live;
}) {
  if (hasRecording(live)) {
    return (
      <>
        <OpenRecording live={live} />
        {live.upload !== null && hasWords(live) && (
          <UploadStatus onRetry={live.actions.retry} upload={live.upload} />
        )}
      </>
    );
  }
  // Nobody can press Record here: the problem above says what to do instead.
  return live.isBlocked ? null : (
    <FirstUse
      isFirst={live.sessions?.length === 0}
      isSentToSite={isSentToSite}
    />
  );
}

function PanelBody({
  isSentToSite,
  live,
}: {
  isSentToSite: boolean;
  live: Live;
}) {
  const openId = storedId(live);
  return (
    <div className="dt-live-body">
      <RecordingOrIntro isSentToSite={isSentToSite} live={live} />
      <div className="dt-live-more">
        <AgentSection hasFile={openId !== null} live={live} />
        <SavedRecordings
          actions={live.actions}
          isOpenAtFirst={!hasRecording(live)}
          openId={openId}
          sessions={live.sessions}
        />
        {live.language !== null && (
          <LanguageSelect
            language={live.language}
            onPick={live.actions.setLanguage}
          />
        )}
      </div>
    </div>
  );
}

function PanelFoot({
  live,
  problemId,
}: {
  live: Live;
  problemId: string | undefined;
}) {
  const { actions, isBlocked } = live;
  const isAdding = hasWords(live);
  const id = storedId(live);
  return (
    <div className="dt-live-foot">
      <button
        aria-describedby={problemId}
        className="dt-btn"
        data-variant="primary"
        disabled={isBlocked}
        onClick={isAdding ? actions.resume : actions.start}
        type="button"
      >
        <MicIcon />
        <span>{isAdding ? RECORD_MORE_NAME : RECORD_NAME}</span>
      </button>
      {id !== null && (
        <DownloadButton
          onDownload={async () => {
            await actions.download(id);
          }}
        />
      )}
    </div>
  );
}

function PanelHead({
  headingId,
  onClose,
  onNew,
}: {
  headingId: string;
  onClose: () => void;
  onNew: (() => void) | null;
}) {
  return (
    <header className="dt-live-head">
      <h2 id={headingId} ref={claimLostFocus} tabIndex={-1}>
        {PANEL_NAME}
      </h2>
      {onNew !== null && (
        <button className="dt-btn" onClick={onNew} type="button">
          <span>{NEW_RECORDING_NAME}</span>
        </button>
      )}
      <button
        aria-label={CLOSE_NAME}
        className="icon-btn"
        onClick={onClose}
        title={CLOSE_NAME}
        type="button"
      >
        <CloseIcon />
      </button>
    </header>
  );
}

export function LivePanel({
  isSentToSite,
  live,
  onClose,
}: {
  isSentToSite: boolean;
  live: Live;
  onClose: () => void;
}) {
  const headingId = useId();
  const problemId = useId();
  const { problem } = live;
  return (
    <div
      aria-labelledby={headingId}
      className="dt-live-panel glass"
      ref={closesOnEscape({ close: onClose, isOpen: true })}
      role="dialog"
    >
      <PanelHead
        headingId={headingId}
        onClose={onClose}
        onNew={hasWords(live) && !live.isBlocked ? live.actions.start : null}
      />
      {problem !== null && <LiveProblemNote id={problemId} problem={problem} />}
      <PanelBody isSentToSite={isSentToSite} live={live} />
      <PanelFoot
        live={live}
        problemId={problem === null ? undefined : problemId}
      />
    </div>
  );
}
