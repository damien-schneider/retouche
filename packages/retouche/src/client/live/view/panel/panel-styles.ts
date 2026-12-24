import { HOVER_CAPABLE } from "../../../styles/tokens";
import { SAID_TYPE } from "../../../voice/feedback/feedback-styles";
import { KEYBOARD_INSET_VAR } from "../keyboard-inset";

export const PANEL_STYLES = `
.dt-live-panel {
  display: flex; flex-direction: column; width: min(360px, 100vw - 16px);
  max-height: min(640px, 100dvh - 32px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px) - var(${KEYBOARD_INSET_VAR}, 0px));
  border-radius: var(--rt-radius-surface); color: var(--rt-text); font-size: 13px; line-height: 18px;
}
.dt-live-panel p { margin: 0; text-wrap: pretty; }
.dt-live-head { display: flex; flex: none; align-items: center; gap: 4px; padding: 8px 8px 4px 16px; }
.dt-live-head h2 { flex: 1; margin: 0; font-size: 14px; font-weight: 600; }
.dt-live-panel > .dt-live-problem { flex: none; margin: 0 16px; padding: 4px 0 12px; }
.dt-live-body {
  display: flex; flex: 1; flex-direction: column; gap: 16px; min-height: 0; padding: 4px 16px 16px;
  overflow-y: auto; overscroll-behavior: contain;
}
.dt-live-intro { display: flex; flex-direction: column; gap: 8px; }
.dt-live-recording { display: flex; flex-direction: column; gap: 12px; }
.dt-live-passages { display: flex; flex-direction: column; gap: 14px; margin: 0; padding: 0; list-style: none; }
.dt-live-passages:empty { display: none; }
.dt-live-passages > li { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
.dt-live-said { ${SAID_TYPE} overflow-wrap: anywhere; }
.dt-live-passages .dt-voice-attachment { max-width: 100%; text-align: start; }
.dt-live-upload { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; color: var(--rt-text-muted); font-size: 12px; }
.dt-live-upload svg { width: 14px; height: 14px; color: var(--rt-added); }
.dt-live-upload[data-state="failed"] > svg { color: var(--rt-error-ink); }
.dt-live-upload[data-state="failed"] > span { flex: 1; min-width: 160px; }
.dt-live-upload .dt-btn svg { color: currentColor; }
.dt-live-more { display: flex; flex-direction: column; border-top: 1px solid var(--rt-border); }
.dt-live-more > .dt-voice-field { min-height: 44px; }
.dt-live-fold { border-bottom: 1px solid var(--rt-border); interpolate-size: allow-keywords; }
.dt-live-fold:last-child { border-bottom: 0; }
.dt-live-fold::details-content { block-size: 0; overflow-y: clip; }
.dt-live-fold[open]::details-content { block-size: auto; }
@media (prefers-reduced-motion: no-preference) {
  .dt-live-fold::details-content { transition: block-size 160ms var(--rt-ease), content-visibility 160ms allow-discrete; }
}
.dt-live-fold > summary { display: flex; align-items: center; gap: 8px; min-height: 44px; font-weight: 500; list-style: none; user-select: none; }
.dt-live-fold > summary::-webkit-details-marker { display: none; }
.dt-live-fold > summary > svg { width: 14px; height: 14px; margin-inline-start: auto; color: var(--rt-text-faint); transition: rotate 160ms var(--rt-ease); }
.dt-live-fold[open] > summary > svg { rotate: 180deg; }
.dt-live-fold-note { color: var(--rt-text-faint); font-size: 12px; font-weight: 400; font-variant-numeric: tabular-nums; }
.dt-live-fold-body { display: flex; flex-direction: column; gap: 10px; padding-bottom: 14px; }
.dt-live-command {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 8px 8px 12px;
  border-radius: var(--rt-radius-card); background: var(--rt-bg-hover);
}
.dt-live-command code { flex: 1 1 180px; min-width: 0; overflow-wrap: anywhere; user-select: all; }
.dt-live-code { display: flex; flex-direction: column; gap: 6px; }
.dt-live-code label { color: var(--rt-text-muted); }
.dt-live-code-row { display: flex; gap: 8px; }
.dt-live-code .dt-voice-key-input { flex: 1; width: auto; }
.dt-live-code .dt-voice-key-input:focus-visible { outline-offset: 0; }
/* Room for "Connecting…", so the field beside it keeps its width. */
.dt-live-code-row > .dt-btn { justify-content: center; min-width: 108px; }
.dt-live-unreachable, .dt-live-by-file { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; }
.dt-live-by-file { padding-top: 12px; border-top: 1px solid var(--rt-border); color: var(--rt-text-muted); }
.dt-live-by-file .dt-live-command { align-self: stretch; color: var(--rt-text); }
.dt-live-unreachable ol { display: flex; flex-direction: column; gap: 4px; margin: 0; padding-inline-start: 20px; color: var(--rt-text-muted); }
.dt-live-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.dt-live-saved { margin-inline: -8px 0; }
/* What was said over its facts: one line has no room for both in a panel this narrow. */
.dt-live-saved .dt-voice-past-main { flex-direction: column; align-items: stretch; gap: 0; padding-block: 5px; }
.dt-live-saved .dt-voice-past-facts { max-width: none; }
/* The only place to delete one, so it never waits for a hover to show. */
.dt-live-saved .dt-voice-past-delete { opacity: 1; }
.dt-live-saved > .dt-voice-reason { width: 100%; padding: 0 8px 6px; }
.dt-live-foot {
  display: flex; flex: none; flex-wrap: wrap; align-items: center; gap: 8px; padding: 10px 16px 14px;
  border-top: 1px solid var(--rt-border);
}
/* The one thing to press here. The raised tab the other panels use fades into this white one. */
.dt-live-foot > [data-variant="primary"] { flex: 1; background: var(--rt-accent-solid); box-shadow: none; color: var(--rt-accent-text); }
.dt-live-foot > .dt-voice-reason { width: 100%; }
@media (max-width: 720px) {
  .dt-live-panel { max-height: calc(100dvh - 16px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px) - var(${KEYBOARD_INSET_VAR}, 0px)); }
}
/* iOS zooms the page into a field whose text is smaller than this. */
@media (pointer: coarse) {
  .dt-live-more .dt-voice-select { min-height: 44px; }
  .dt-live-code .dt-voice-key-input { height: 44px; font-size: 16px; }
}
${HOVER_CAPABLE} {
  .dt-live-passages button.dt-voice-attachment:hover { background: var(--rt-bg-hover); }
  .dt-live-foot > [data-variant="primary"]:hover:disabled { background: var(--rt-accent-solid); }
  .dt-live-foot > [data-variant="primary"]:hover:not(:disabled) { background: color-mix(in oklab, var(--rt-accent-solid), black 10%); }
  .dt-live-fold > summary:hover { color: var(--rt-accent-ink); }
}
`;
