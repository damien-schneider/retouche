import { FEEDBACK_STYLES } from "./feedback/feedback-styles";
import { FIGURE_STYLES } from "./feedback/figure/figure-styles";
import { PAGE_STYLES } from "./page/page-styles";
import { COMPOSER_STYLES } from "./view/composer/composer-styles";
import { HISTORY_STYLES } from "./view/history/history-styles";
import { LIVE_STYLES, RECORDING_MARK } from "./view/live/live-styles";
import { PICTURE_STYLES } from "./view/start/picture-styles";
import { VIEW_STYLES } from "./view/view-styles";

/** Recording, the session it makes and those saved before it. */
export const RECORDER_STYLES = `
${LIVE_STYLES}
${VIEW_STYLES}
${PICTURE_STYLES}
${FEEDBACK_STYLES}
${FIGURE_STYLES}
${PAGE_STYLES}
${HISTORY_STYLES}
${COMPOSER_STYLES}
@media (prefers-reduced-motion: reduce) {
  .dt-voice-meter i { scale: none; opacity: calc(.3 + var(--level, 0) * var(--reach, 1) * .7); }
  .dt-voice-shimmer { background: none; -webkit-text-fill-color: currentColor; animation: none; }
  ${RECORDING_MARK} { animation: none; }
  .dt-voice-fold, .dt-voice-fold-toggle svg { transition: none; }
  .dt-voice-orb > *, .dt-voice-glow::before { transition: none; }
}
`;
