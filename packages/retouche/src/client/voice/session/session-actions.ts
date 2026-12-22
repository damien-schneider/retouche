import type { VoiceActions } from "../voice";
import type { ShotUrls } from "./shot-urls";
import type { SessionSync } from "./sync/session-sync";

type SessionActions = Pick<
  VoiceActions,
  "dismiss" | "loadShot" | "preview" | "restore" | "undo" | "uploadFigure"
>;

export function sessionActions(
  sync: SessionSync,
  shotUrls: ShotUrls
): SessionActions {
  return {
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
