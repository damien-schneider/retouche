export const FIGURE_STYLES = `
.dt-voice-figure {
  display: flex; justify-content: center; width: calc(100% + 2 * var(--dt-card-inline)); margin: 2px calc(-1 * var(--dt-card-inline));
  background: var(--rt-bg-subtle); box-shadow: inset 0 1px 0 var(--rt-border), inset 0 -1px 0 var(--rt-border); cursor: zoom-in;
}
.dt-voice-figure:active > * { scale: none; }
.dt-voice-figure:focus-visible { outline-offset: -2px; }
.dt-voice-view { position: relative; display: block; width: 100%; overflow: hidden; }
.dt-voice-view[data-hidden="true"] > * { visibility: hidden; }
.dt-voice-shot { position: absolute; inset: 0; }
.dt-voice-shot img { display: block; width: 100%; height: 100%; user-select: none; }
.dt-voice-shot-wait { position: absolute; inset: 0; background: var(--rt-bg-hover); animation: rt-fade 200ms var(--rt-ease); }
.dt-voice-shot svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.dt-voice-mark {
  fill: color-mix(in srgb, var(--rt-accent) 8%, transparent); stroke: var(--rt-accent);
  stroke-width: 2px; vector-effect: non-scaling-stroke;
}
.dt-voice-arrow path { fill: none; stroke: var(--rt-accent); stroke-width: 2.5px; stroke-linecap: round; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
.dt-voice-arrow [data-halo="true"] { stroke: var(--rt-card); stroke-width: 6px; }
.dt-shot-viewer {
  position: fixed; inset: 0; width: 100vw; height: 100dvh; max-width: none; max-height: none; margin: 0; padding: 24px;
  border: 0; background: transparent; color: var(--rt-text); overflow: hidden; cursor: zoom-out;
}
.dt-shot-viewer[open] { display: flex; align-items: center; justify-content: center; }
.dt-shot-viewer::backdrop { background: transparent; }
.dt-shot-viewer-hit {
  position: absolute; inset: 0; display: block; padding: 0; border: 0; background: rgb(0 0 0 / 80%); cursor: zoom-out;
  transition: opacity 280ms var(--rt-ease);
}
@starting-style { .dt-shot-viewer[open] .dt-shot-viewer-hit { opacity: 0; } }
.dt-shot-viewer-hit:focus-visible { outline: none; }
.dt-shot-viewer-close {
  position: absolute; top: 16px; right: 16px; display: flex; align-items: center; justify-content: center;
  width: var(--hit); height: var(--hit); border-radius: var(--rt-pill); background: var(--rt-card); box-shadow: var(--rt-card-ring);
  color: var(--rt-text-muted); transition: color 120ms var(--rt-ease);
}
.dt-shot-viewer-hit:hover .dt-shot-viewer-close { color: var(--rt-text); }
.dt-shot-viewer-hit:focus-visible .dt-shot-viewer-close { outline: 2px solid var(--rt-accent); outline-offset: 2px; }
.dt-shot-viewer[data-closing="true"] .dt-shot-viewer-hit { opacity: 0; transition-duration: 160ms; transition-timing-function: var(--rt-ease-exit); }
.dt-shot-viewer-frame {
  position: relative; display: block; overflow: hidden; border-radius: 6px; box-shadow: 0 24px 64px rgb(0 0 0 / 45%); pointer-events: none;
  transform-origin: 0 0; transition: translate 280ms var(--rt-ease-spring), scale 280ms var(--rt-ease-spring);
}
.dt-shot-viewer-frame:is([data-morph="from"], [data-morph="out"]) { translate: var(--morph-x) var(--morph-y); scale: var(--morph-scale); }
.dt-shot-viewer-frame[data-morph="from"] { transition: none; }
.dt-shot-viewer-frame[data-morph="out"] { transition-duration: 200ms; }
@media (prefers-reduced-motion: reduce) {
  .dt-shot-viewer-frame { transition: none; }
}
`;
