import type { MouseEvent } from "react";

import { commands, type RetoucheView } from "../app/contract.gen";
import { followSize } from "../app/follow-size";
import { type Store, useStore } from "../app/store";
import { AfterOrb, BeforeOrb, LeaveButton } from "./beside-orb";
import { TranscriptButton } from "./controls";
import { CopyPromptButton } from "./copy-prompt-button";
import { NoticeCard } from "./notice/notice-card";
import { RecordOrb } from "./record-orb";

export function Bar({ retouche }: { retouche: Store<RetoucheView> }) {
  const view = useStore(retouche);
  // The glass appears with the first thing there is to see in it.
  return view.isReady ? <Dock view={view} /> : null;
}

/** Tells the bar being worked on from the installed one, which records it. Under the orb, nothing else is. */
function DevTag() {
  return (
    <span className="bg-pointed pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 rounded-full px-1.5 text-[0.5625rem]/3 font-semibold text-black">
      Dev
    </span>
  );
}

/** Puts the glass, which the system draws, under the page. */
const fitGlass = followSize(({ height, width }) => {
  void commands.fitBar(width, height);
});

function showMenu({ clientX, clientY }: MouseEvent): void {
  void commands.showMenu({ x: clientX, y: clientY });
}

/**
 * The dock of the web version: the orb sits in a notch of its top edge, which `shape.rs` cuts. It is as
 * wide in every state, so that nothing moves from one to the next. `bottom-6` is `MARGIN` in `bar.rs`.
 */
function Dock({ view }: { view: RetoucheView }) {
  const { kind } = view.recorder;
  return (
    <div
      className="on-glass fixed inset-x-0 bottom-6 flex flex-col items-center gap-9"
      onContextMenu={showMenu}
    >
      {view.notice && <NoticeCard notice={view.notice} />}
      <div
        aria-label="Retouche"
        className="relative grid h-12 w-106 grid-cols-[minmax(0,1fr)_4.75rem_minmax(0,1fr)] items-center px-2"
        // Dragged alone, it would come off the transcript it stands in.
        data-tauri-drag-region={view.transcript.isOpen ? "false" : "deep"}
        ref={fitGlass}
        role="toolbar"
      >
        <div className="flex items-center">
          <TranscriptButton isOpen={view.transcript.isOpen} />
          {(kind === "idle" || kind === "recording") && (
            <CopyPromptButton
              isAboutConversation={view.promptedConversation !== null}
              isIconAlone={kind === "idle"}
            />
          )}
          <div className="flex grow justify-center">
            <BeforeOrb view={view} />
          </div>
        </div>
        <RecordOrb
          isDisabled={kind === "idle" && !view.canRecord}
          state={kind}
        />
        <div className="flex items-center">
          <div className="flex grow justify-center">
            <AfterOrb view={view} />
          </div>
          <LeaveButton state={kind} />
        </div>
        {import.meta.env.DEV && <DevTag />}
      </div>
    </div>
  );
}
