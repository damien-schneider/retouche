import { CONTENT_STYLES } from "../../styles/content-styles";
import { DOTS_STYLES } from "../../styles/dots-styles";
import { MEASURED_STYLES, SOURCE_STYLES } from "../../styles/inspector-styles";
import { CARD_STYLES } from "../../styles/notes-styles";
import { PICKER_STYLES } from "../../styles/picker-styles";
import {
  HOVER_CAPABLE,
  REDUCED_MOTION,
  REDUCED_MOTION_STYLES,
  safeInset,
  TOKEN_STYLES,
  Z_INDEX,
} from "../../styles/tokens";
import { FEEDBACK_STYLES } from "../../voice/feedback/feedback-styles";
import { FIGURE_STYLES } from "../../voice/feedback/figure/figure-styles";
import { PAGE_STYLES } from "../../voice/page/page-styles";
import { HISTORY_STYLES } from "../../voice/view/history/history-styles";
import { LIVE_STYLES, RECORDING_MARK } from "../../voice/view/live/live-styles";
import { VIEW_STYLES } from "../../voice/view/view-styles";
import { KEYBOARD_INSET_VAR } from "./keyboard-inset";
import { LIVE_NOTES_STYLES } from "./notes/live-notes-styles";
import { PANEL_STYLES } from "./panel/panel-styles";

const GAP = "16px";
const NARROW_GAP = "8px";

const DOCK_STYLES = `
.dt-live-open, .dt-live-bar, .dt-live-panel {
  position: fixed; right: ${safeInset("right", GAP)}; bottom: calc(${safeInset("bottom", GAP)} + var(${KEYBOARD_INSET_VAR}, 0px));
  z-index: ${Z_INDEX.surface}; animation: dt-live-in 180ms var(--rt-ease);
}
@keyframes dt-live-in { from { opacity: 0; translate: 0 6px; } }
.dt-live-open { display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; border-radius: 50%; color: var(--rt-text); }
.dt-live-open svg { width: 18px; height: 18px; }
.dt-live-open .dt-voice-alert { top: 1px; right: 1px; width: 10px; height: 10px; }
.dt-live-bar {
  display: flex; flex-direction: column; gap: 8px; max-width: calc(100vw - 2 * ${GAP}); padding: 6px 6px 6px 16px;
  border-radius: 24px; color: var(--rt-text); font-size: 13px; outline: none;
}
.dt-live-bar > .dt-live-problem { max-width: 400px; margin: 0; padding: 8px 10px 0 0; }
.dt-live-bar-row { display: flex; align-items: center; gap: 10px; min-height: 36px; }
.dt-live-bar-tools { display: flex; align-items: center; gap: 4px; margin-inline-start: auto; }
.dt-live-bar .dt-voice-ticker { width: 200px; }
.dt-live-wait { color: var(--rt-text-muted); white-space: nowrap; }
.dt-live-stop svg { color: var(--rt-error-ink); }
.dt-voice-select-popup { min-width: min(320px, var(--available-width)); }
@media (max-width: 720px) {
  .dt-live-open, .dt-live-bar, .dt-live-panel { right: ${safeInset("right", NARROW_GAP)}; bottom: calc(${safeInset("bottom", NARROW_GAP)} + var(${KEYBOARD_INSET_VAR}, 0px)); }
  .dt-live-bar { left: ${safeInset("left", NARROW_GAP)}; max-width: none; padding-block: 8px; }
  .dt-live-bar-row { flex-wrap: wrap; row-gap: 2px; }
  /* Too narrow for one line: the words being heard take a line of their own, above the controls. */
  .dt-live-bar .dt-voice-ticker { display: inline-flex; order: -1; flex: 1 0 100%; width: auto; margin-inline-end: 10px; line-height: 24px; }
}
${HOVER_CAPABLE} {
  .dt-live-open:hover { color: var(--rt-accent-ink); }
}
${REDUCED_MOTION} {
  .dt-voice-meter i { scale: none; opacity: calc(.3 + var(--level, 0) * var(--reach, 1) * .7); }
  .dt-voice-shimmer { background: none; -webkit-text-fill-color: currentColor; animation: none; }
  ${RECORDING_MARK} { animation: none; }
}
`;

export const LIVE_OVERLAY_STYLES = [
  TOKEN_STYLES,
  CONTENT_STYLES,
  DOTS_STYLES,
  PICKER_STYLES,
  CARD_STYLES,
  MEASURED_STYLES,
  SOURCE_STYLES,
  LIVE_STYLES,
  VIEW_STYLES,
  FEEDBACK_STYLES,
  FIGURE_STYLES,
  PAGE_STYLES,
  HISTORY_STYLES,
  PANEL_STYLES,
  DOCK_STYLES,
  LIVE_NOTES_STYLES,
  REDUCED_MOTION_STYLES,
].join("");
