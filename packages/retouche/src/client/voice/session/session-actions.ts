import type { PanelActions, VoiceActions, VoiceProblem } from "../voice";
import type { ShotUrls } from "./shot-urls";
import type { AnalysisRunner } from "./sync/analysis-runner";
import type { SessionSync } from "./sync/session-sync";

export type ControllerActions = Omit<VoiceActions, keyof PanelActions>;

type SessionActions = Pick<
  VoiceActions,
  | "analyze"
  | "dismiss"
  | "loadShot"
  | "preview"
  | "restore"
  | "undo"
  | "uploadFigure"
>;

/** The ways to record, doing nothing while `blocker` is sure to fail them. */
export function unlessBlocked(
  actions: Pick<VoiceActions, "resume" | "start">,
  blocker: VoiceProblem | null
): Pick<VoiceActions, "resume" | "start"> {
  const guarded = (action: () => void) => () => {
    if (blocker === null) {
      action();
    }
  };
  return { resume: guarded(actions.resume), start: guarded(actions.start) };
}

export function sessionActions(
  sync: SessionSync,
  shotUrls: ShotUrls,
  analysis: AnalysisRunner
): SessionActions {
  return {
    analyze: () => {
      analysis.run();
    },
    dismiss: (feedbackId) => {
      void sync.cards.dismiss(feedbackId);
    },
    loadShot: async (shotId) =>
      sync.id === null ? null : await shotUrls.load(sync.id, shotId),
    preview: async (images) => await sync.preview(images),
    restore: (feedbackId) => {
      void sync.cards.restore(feedbackId);
    },
    undo: (feedbackId) => {
      void sync.post({ feedbackId, kind: "undo" });
    },
    uploadFigure: async (upload) => await sync.uploadFigure(upload),
  };
}
