import { HOVER_CAPABLE } from "../../../../../styles/tokens";

export const MODEL_STYLES = `
.dt-model-logo { flex: none; width: 14px; height: 14px; color: var(--rt-text-muted); }
.dt-voice-select-item .dt-model-logo { align-self: flex-start; width: 16px; height: 16px; margin-top: 2px; }
.dt-model-tag { display: inline-flex; align-items: center; gap: 5px; }
.dt-model-tag .dt-model-logo { width: 12px; height: 12px; color: currentColor; }
.dt-voice-select-item:has(.dt-model-logo) { gap: 10px; }
.dt-model-level { display: flex; flex: none; align-items: center; gap: 4px; color: var(--rt-text-muted); font-weight: 400; }
.dt-voice-select-footer { padding: 8px; border-top: 1px solid var(--rt-border); }
.dt-thinking { --dt-thinking-pad: 3px; display: flex; flex-direction: column; gap: 6px; }
.dt-thinking-track {
  position: relative; display: flex; height: 32px; padding: var(--dt-thinking-pad);
  border-radius: calc(var(--rt-radius-xs) + var(--dt-thinking-pad)); background: var(--rt-bg-hover); box-shadow: var(--rt-well); cursor: pointer; touch-action: pan-y; user-select: none;
}
.dt-thinking[aria-disabled="true"] .dt-thinking-track { cursor: default; opacity: .5; }
/* A touch lands on the ramp a little above and below its 32px row too. */
.dt-thinking-track::before { content: ""; position: absolute; inset: -6px 0; }
.dt-thinking-track:has(> .dt-thinking-input:focus-visible) { outline: 2px solid var(--rt-accent); outline-offset: 2px; }
.dt-thinking-pill {
  position: absolute; inset-block: var(--dt-thinking-pad); border-radius: var(--rt-radius-xs);
  background: var(--rt-tab); box-shadow: var(--rt-tab-edge); filter: var(--rt-tab-lift); pointer-events: none;
  transition: left 160ms var(--rt-ease-spring), right 260ms var(--rt-ease-spring);
}
/* The leading edge leaves first and the trailing edge follows, so the pill stretches toward the new level. */
.dt-thinking-pill[data-forward="false"] { transition-duration: 260ms, 160ms; }
.dt-thinking-stop {
  position: relative; display: flex; flex-basis: 0; align-items: center; justify-content: center; gap: 6px; min-width: 0;
  color: var(--rt-text-muted); transition: flex-grow 260ms var(--rt-ease-spring), color 160ms var(--rt-ease);
}
.dt-thinking-stop[data-passed="true"] { color: color-mix(in oklab, var(--rt-text) 60%, transparent); }
.dt-thinking-stop[data-picked="true"] { color: var(--rt-text); }
.dt-thinking-brain { flex: none; width: 14px; height: 14px; }
.dt-thinking-stop-label {
  overflow: hidden; max-width: 0; margin-inline-start: -6px; opacity: 0; white-space: nowrap; font-size: 12px; font-weight: 500;
  transition: max-width 260ms var(--rt-ease-spring), margin 260ms var(--rt-ease-spring), opacity 160ms var(--rt-ease);
}
.dt-thinking-stop[data-picked="true"] > .dt-thinking-stop-label { max-width: 96px; margin-inline-start: 0; opacity: 1; }
.dt-thinking-input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; pointer-events: none; appearance: none; }
${HOVER_CAPABLE} {
  .dt-thinking:not([aria-disabled="true"]) .dt-thinking-stop:hover { color: var(--rt-text); }
}
@media (prefers-reduced-motion: reduce) {
  .dt-thinking-pill, .dt-thinking-stop, .dt-thinking-stop-label { transition: none; }
}
`;
