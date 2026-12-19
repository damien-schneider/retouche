export const FIGURE_STYLES = `
.dt-voice-figure { display: block; max-width: 100%; border-radius: 14px; cursor: zoom-in; }
.dt-voice-figure:active > * { scale: none; }
.dt-voice-view { position: relative; display: block; width: 100%; overflow: hidden; border-radius: inherit; background: var(--rt-bg-subtle); }
.dt-voice-view::after { content: ""; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 1px var(--rt-border); pointer-events: none; }
.dt-voice-view[data-hidden="true"] > * { visibility: hidden; }
.dt-voice-shot { position: absolute; inset: 0; }
.dt-voice-shot img { display: block; width: 100%; height: 100%; user-select: none; }
.dt-voice-shot-wait { position: absolute; inset: 0; background: var(--rt-bg-hover); animation: rt-fade 200ms var(--rt-ease); }
.dt-voice-shot svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.dt-voice-mark { fill: color-mix(in srgb, var(--rt-accent) 8%, transparent); stroke: var(--rt-accent); }
.dt-voice-arrow path { fill: none; stroke: var(--rt-accent); stroke-linecap: round; stroke-linejoin: round; }
.dt-voice-arrow [data-halo="true"] { stroke: var(--rt-card); }
.dt-voice-develop { position: absolute; inset: 0; width: 100%; height: 100%; color: var(--rt-accent); pointer-events: none; }
/* Until the card knows whether it lands, its picture waits, so a developing one never flashes in whole first. */
.dt-voice-view:is([data-develop="deciding"], [data-develop="developing"]) .dt-voice-shot { visibility: hidden; }
.dt-voice-view[data-develop="developing"]::before {
  content: ""; position: absolute; inset: 0;
  background:
    radial-gradient(34% 46% at var(--focus-x) var(--focus-y), color-mix(in oklab, var(--rt-accent) 55%, #f9f9e1), transparent),
    radial-gradient(56% 66% at calc(var(--focus-x) + 12%) calc(var(--focus-y) + 16%), color-mix(in oklab, var(--rt-accent) 75%, var(--rt-error)), transparent);
  filter: blur(18px); opacity: .5; transform-origin: var(--focus-x) var(--focus-y);
  animation: dt-voice-brew 2.8s ease-in-out infinite alternate;
}
@keyframes dt-voice-brew { from { opacity: .28; scale: .82; rotate: -10deg; } to { opacity: .6; scale: 1.12; rotate: 10deg; } }
.dt-voice-view[data-develop="fade"] .dt-voice-shot img { animation: rt-fade 240ms var(--rt-ease); }
/* Once the picture shows, its outline draws itself around the element, then the arrow strokes in toward it. */
.dt-voice-view:is([data-develop="drawn"], [data-develop="fade"], [data-develop="plain"]) .dt-voice-mark {
  stroke-dasharray: 1; animation: dt-voice-trace 420ms var(--rt-ease) backwards, dt-voice-tint 280ms var(--rt-ease) 280ms backwards;
}
.dt-voice-view:is([data-develop="drawn"], [data-develop="fade"], [data-develop="plain"]) .dt-voice-arrow path {
  stroke-dasharray: 1; animation: dt-voice-trace 300ms var(--rt-ease) 200ms backwards;
}
@keyframes dt-voice-trace { from { stroke-dashoffset: 1; } }
@keyframes dt-voice-tint { from { fill-opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .dt-voice-view::before, .dt-voice-view :is(.dt-voice-mark, .dt-voice-arrow path) { animation: none; }
}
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
  width: var(--hit); height: var(--hit); border-radius: calc(var(--hit) / 3); background: linear-gradient(var(--rt-card), var(--rt-card)) var(--rt-bg); box-shadow: var(--rt-card-ring);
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
