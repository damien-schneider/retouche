export const RUN_STYLES = `
.dt-voice-run-facts { display: flex; flex-wrap: wrap; align-items: center; gap: 0 6px; min-width: 0; margin: 0; font-variant-numeric: tabular-nums; }
.dt-voice-run-facts > :is(span, time) + :is(span, time):not(.dt-voice-run-tokens)::before { content: "·"; margin-inline-end: 6px; color: var(--rt-text-faint); }
/* The usage icon parts the count from the agent's name, so it takes no dot. */
.dt-voice-run-tokens { display: inline-flex; align-items: center; gap: 4px; margin-inline-start: 2px; }
.dt-voice-run-facts > .dt-voice-run-tokens svg { width: 12px; height: 12px; }
.dt-voice-run { display: flex; flex-direction: column; gap: 10px; padding: 4px 0; color: var(--rt-text-muted); font-size: 12px; line-height: 16px; }
.dt-voice-run-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 2px 12px; margin: 0; }
.dt-voice-run-status { color: var(--rt-text-muted); font-size: 13px; font-weight: 500; animation: dt-voice-word 260ms var(--rt-ease) backwards; }
.dt-voice-run-head > .dt-voice-run-facts { color: var(--rt-text-faint); }
.dt-voice-run-thinking {
  display: flex; flex-direction: column; justify-content: flex-end; max-height: 54px; overflow: hidden;
  mask-image: linear-gradient(to bottom, transparent, #000 18px);
}
.dt-voice-run-thinking p { flex: none; margin: 0; color: var(--rt-text-faint); font-size: 12.5px; line-height: 18px; text-wrap: pretty; }
.dt-voice-run :is(ol) { display: flex; flex-direction: column; gap: 4px; margin: 0; padding: 0; list-style: none; }
.dt-voice-run-tools li { display: flex; align-items: center; gap: 8px; min-width: 0; color: var(--rt-text-faint); transition: color 200ms var(--rt-ease); }
.dt-voice-run-tools li > span:last-child { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.dt-voice-run-tools [data-state="running"] { color: var(--rt-text-muted); }
.dt-body .dt-voice-run-tools > [data-ghost="leaving"] {
  opacity: 0; scale: 1; translate: 0 calc(-100% - 4px);
  transition: opacity 160ms var(--rt-ease-exit), translate 220ms var(--rt-ease-morph);
}
.dt-voice-run-tools [data-act="read"] { --hue: 240; }
.dt-voice-run-tools [data-act="search"] { --hue: 165; }
.dt-voice-run-tools [data-act="run"] { --hue: 285; }
.dt-voice-run-tools [data-act="edit"] { --hue: 75; }
.dt-voice-run-tools [data-act="fetch"] { --hue: 210; }
.dt-voice-run-tools [data-act="think"] { --hue: 340; }
.dt-voice-run-tools :is([data-act="other"], [data-state="failed"]) { --chroma: 0; }
.dt-voice-chip {
  --chroma: .075;
  position: relative; display: grid; flex: none; place-items: center; width: 20px; height: 20px; border-radius: 50%;
  color: oklch(var(--rt-clay-ink) calc(var(--chroma) * 1.6) var(--hue, 0));
  background: radial-gradient(circle at 34% 26%,
    oklch(var(--rt-clay-top) calc(var(--chroma) * .5) var(--hue, 0)),
    oklch(var(--rt-clay) var(--chroma) var(--hue, 0)) 58%,
    oklch(var(--rt-clay-low) var(--chroma) var(--hue, 0)));
  box-shadow:
    inset 0 1px 1px rgb(255 255 255 / 55%), inset 0 -2px 3px rgb(0 0 0 / 12%),
    0 1px 1.5px rgb(0 0 0 / 16%), 0 3px 6px -2px oklch(var(--rt-clay-low) var(--chroma) var(--hue, 0));
}
.dt-voice-chip > svg { width: 12px; height: 12px; }
.dt-voice-chip::before {
  content: ""; position: absolute; inset: -3px; border-radius: 50%;
  background: conic-gradient(transparent 0 50%, var(--rt-accent));
  mask: radial-gradient(farthest-side, transparent calc(100% - 1.75px), #000 calc(100% - 1.25px));
  opacity: 0; transition: opacity 240ms var(--rt-ease);
  animation: dt-voice-spin 900ms linear infinite paused;
}
.dt-voice-run-tools [data-state="running"] .dt-voice-chip::before { opacity: 1; animation-play-state: running; }
.dt-voice-run-tools :is([data-state="done"], [data-state="failed"]) .dt-voice-chip { animation: dt-voice-squish 360ms var(--rt-ease-spring); }
@keyframes dt-voice-squish { from { scale: .82; } }
@keyframes dt-voice-spin { to { rotate: 1turn; } }
.dt-voice-chip-badge {
  position: absolute; right: -3px; bottom: -3px; display: grid; place-items: center; width: 11px; height: 11px; border-radius: 50%;
  background: var(--rt-added); color: #fff; box-shadow: 0 0 0 1.5px var(--rt-canvas);
  animation: dt-voice-tick 260ms var(--rt-ease-spring) 60ms backwards;
}
[data-state="failed"] .dt-voice-chip-badge { background: var(--rt-error); }
@keyframes dt-voice-tick { from { opacity: 0; scale: .4; } }
.dt-voice-chip-badge svg { width: 8px; height: 8px; stroke-dasharray: 1; animation: dt-voice-draw 240ms var(--rt-ease) 140ms backwards; }
@keyframes dt-voice-draw { from { stroke-dashoffset: 1; } }
.dt-voice-run-drafts { padding-top: 8px; border-top: 1px solid var(--rt-border); }
.dt-voice-run-drafts li { animation: dt-voice-word 260ms var(--rt-ease) backwards; }
.dt-voice-run-drafts li { color: var(--rt-text); font-size: 13px; font-weight: 500; line-height: 18px; text-wrap: pretty; }
.dt-voice-run-drafts li::before { content: counter(list-item) ". "; color: var(--rt-text-faint); font-variant-numeric: tabular-nums; }
@media (prefers-reduced-motion: reduce) {
  .dt-voice-run-status, .dt-voice-chip, .dt-voice-chip::before, .dt-voice-chip-badge, .dt-voice-chip-badge svg { animation: none; }
}
`;
