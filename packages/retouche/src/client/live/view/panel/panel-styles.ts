/** What the panel only shows on a deployed site: who gets the session, and how it is getting there. */
export const LIVE_PANEL_STYLES = `
.dt-live-start-note { max-width: 300px; margin: 0; color: var(--rt-text-muted); text-align: center; text-wrap: pretty; }
.dt-live-upload { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 6px; color: var(--rt-text-muted); font-size: 12px; }
.dt-live-upload svg { width: 14px; height: 14px; color: var(--rt-added); }
.dt-live-upload[data-state="failed"] > svg { color: var(--rt-error-ink); }
.dt-live-upload[data-state="failed"] > span { flex: 1; min-width: 160px; }
.dt-live-upload .dt-btn svg { color: currentColor; }
.dt-live-agent, .dt-live-agent > section { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; }
.dt-live-agent { gap: 14px; }
.dt-live-agent > section { align-self: stretch; }
.dt-live-agent :is(p, h3) { margin: 0; text-wrap: pretty; }
.dt-live-agent h3 { font-size: 13px; font-weight: 600; line-height: 18px; }
.dt-live-command {
  display: flex; flex-wrap: wrap; align-self: stretch; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 8px 8px 12px;
  border-radius: var(--rt-radius-card); background: var(--rt-bg-hover);
}
.dt-live-command code { flex: 1 1 180px; min-width: 0; overflow-wrap: anywhere; user-select: all; }
.dt-live-code-form { display: flex; flex-direction: column; align-self: stretch; gap: 6px; }
.dt-live-code-form label { color: var(--rt-text-muted); }
.dt-live-code-row { display: flex; gap: 8px; }
.dt-live-code-form .dt-voice-key-input { flex: 1; width: auto; }
.dt-live-code-form .dt-voice-key-input:focus-visible { outline-offset: 0; }
/* Room for "Connecting…", so the field beside it keeps its width. */
.dt-live-code-row > .dt-btn { justify-content: center; min-width: 108px; }
.dt-live-unreachable, .dt-live-by-file { display: flex; flex-direction: column; align-items: flex-start; align-self: stretch; gap: 8px; }
.dt-live-by-file { color: var(--rt-text-muted); }
.dt-live-by-file .dt-live-command { color: var(--rt-text); }
.dt-live-unreachable ol { display: flex; flex-direction: column; gap: 4px; margin: 0; padding-inline-start: 20px; color: var(--rt-text-muted); }
/* Three things share the row: what was said takes the first line, its facts the second. */
.dt-voice-past:has(> .icon-btn) .dt-voice-past-main { flex-direction: column; align-items: stretch; gap: 0; padding-block: 5px; }
.dt-voice-past:has(> .icon-btn) .dt-voice-past-facts { max-width: none; }
.dt-voice-past > .dt-voice-reason { width: 100%; padding: 0 8px 6px; }
/* iOS zooms the page into a field whose text is smaller than this. */
@media (pointer: coarse) {
  .dt-live-code-form .dt-voice-key-input, .dt-live-code-row > .dt-btn { height: 44px; }
  .dt-live-code-form .dt-voice-key-input { font-size: 16px; }
  .dt-live-agent .dt-btn { min-height: 44px; }
}
`;
