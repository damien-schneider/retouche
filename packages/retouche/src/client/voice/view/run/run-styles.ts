export const RUN_STYLES = `
.dt-voice-run-facts { display: flex; flex-wrap: wrap; align-items: center; gap: 0 6px; min-width: 0; margin: 0; font-variant-numeric: tabular-nums; }
.dt-voice-run-facts > :is(span, time) + :is(span, time)::before { content: "·"; margin-inline-end: 6px; color: var(--rt-text-faint); }
.dt-voice-run { display: flex; flex-direction: column; gap: 10px; padding: 4px 0; color: var(--rt-text-muted); font-size: 12px; line-height: 16px; }
.dt-voice-run-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 2px 12px; margin: 0; }
.dt-voice-run-head > .dt-voice-shimmer { color: var(--rt-text-muted); font-size: 13px; font-weight: 500; }
.dt-voice-run-head > .dt-voice-run-facts { color: var(--rt-text-faint); }
.dt-voice-run-thinking {
  display: flex; flex-direction: column; justify-content: flex-end; max-height: 54px; overflow: hidden;
  mask-image: linear-gradient(to bottom, transparent, #000 18px);
}
.dt-voice-run-thinking p { flex: none; margin: 0; color: var(--rt-text-faint); font-size: 12.5px; line-height: 18px; text-wrap: pretty; }
.dt-voice-run :is(ol) { display: flex; flex-direction: column; gap: 4px; margin: 0; padding: 0; list-style: none; }
.dt-voice-run-tools li { display: flex; align-items: center; gap: 6px; min-width: 0; }
.dt-voice-run-tools li > span:last-child { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-family: var(--rt-font-mono); }
.dt-voice-run-tools [role="img"] { display: grid; flex: none; place-items: center; width: 14px; height: 14px; }
.dt-voice-run-tools svg { width: 12px; height: 12px; }
.dt-voice-run-tools li { color: var(--rt-text-faint); transition: color 200ms var(--rt-ease); }
.dt-voice-run-tools [data-state="running"] { color: var(--rt-text-muted); }
.dt-voice-run-tools [data-state="done"] svg { animation: dt-voice-tick 220ms var(--rt-ease-spring) backwards; }
@keyframes dt-voice-tick { from { opacity: 0; scale: .4; } }
.dt-voice-run-tools [data-state="failed"] [role="img"] { color: var(--rt-error-ink); }
.dt-voice-run-tools [data-state="running"] i {
  width: 10px; height: 10px; border: 1.5px solid currentColor; border-inline-end-color: transparent; border-radius: 50%;
  animation: dt-voice-spin 800ms linear infinite;
}
@keyframes dt-voice-spin { to { rotate: 1turn; } }
.dt-voice-run-drafts { padding-top: 8px; border-top: 1px solid var(--rt-border); }
.dt-voice-run-drafts li { animation: dt-voice-word 260ms var(--rt-ease) backwards; }
.dt-voice-run-drafts li { color: var(--rt-text); font-size: 13px; font-weight: 500; line-height: 18px; text-wrap: pretty; }
.dt-voice-run-drafts li::before { content: counter(list-item) ". "; color: var(--rt-text-faint); font-variant-numeric: tabular-nums; }
@media (prefers-reduced-motion: reduce) {
  .dt-voice-run-tools [data-state="running"] i { animation: none; border-inline-end-color: currentColor; opacity: .6; }
}
`;
