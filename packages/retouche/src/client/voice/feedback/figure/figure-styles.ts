import { HOVER_CAPABLE } from "../../../styles/tokens";

// The full-screen picture morphs from and back to the figure, so it lands on this curve.
const FIGURE_RADIUS = "14px";

export const FIGURE_STYLES = `
.dt-voice-figure { position: relative; display: block; max-width: 100%; border-radius: ${FIGURE_RADIUS}; }
.dt-voice-zoom { display: block; width: 100%; border-radius: inherit; cursor: zoom-in; }
.dt-voice-zoom:active > * { scale: none; }
/* The outline's hit area, a little wider than the outline so a small element stays easy to reach. */
.dt-voice-target { position: absolute; }
.dt-voice-target::before { content: ""; position: absolute; inset: -6px; }
/* Its height sets TAG.hang in feedback-figure.tsx, which places it. */
.dt-voice-tag {
  position: absolute; display: flex; align-items: center; gap: 6px; height: 24px; padding: 0 8px; border-radius: var(--rt-pill);
  background: linear-gradient(var(--rt-card), var(--rt-card)) var(--rt-bg); box-shadow: var(--rt-card-ring);
  font-size: 12px; white-space: nowrap; pointer-events: none;
}
.dt-voice-pointed { display: flex; align-items: baseline; gap: 6px; max-width: 100%; margin: 0; padding-inline: 8px; font-size: 12px; white-space: nowrap; text-decoration: none; }
.dt-voice-shot-lost { display: flex; align-items: center; padding-inline: 8px 0; }
:is(.dt-voice-tag, .dt-voice-pointed) strong { flex: none; color: var(--rt-text); font-weight: 500; }
:is(.dt-voice-tag, .dt-voice-pointed) span { min-width: 0; overflow: hidden; color: var(--rt-text-faint); text-overflow: ellipsis; }
.dt-voice-figure:has(.dt-voice-view:is([data-develop="deciding"], [data-develop="developing"], [data-hidden="true"])) .dt-voice-tag { visibility: hidden; }
${HOVER_CAPABLE} {
  .dt-voice-tag { opacity: 0; transition: opacity 120ms var(--rt-ease); }
  .dt-voice-figure:has(.dt-voice-target:hover, :focus-visible) .dt-voice-tag { opacity: 1; }
  /* A linked outline lights up and its path brightens: a click opens the call site. */
  .dt-voice-figure:has(a.dt-voice-target:hover) .dt-voice-mark { fill: color-mix(in srgb, var(--rt-accent) 14%, transparent); }
  :is(.dt-voice-figure:has(a.dt-voice-target:hover) .dt-voice-tag, a.dt-voice-pointed:hover) span { color: var(--rt-text-muted); }
}
.dt-voice-view { position: relative; display: block; width: 100%; overflow: hidden; border-radius: inherit; background: var(--rt-bg-subtle); }
.dt-voice-view::after { content: ""; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 1px var(--rt-border); pointer-events: none; }
.dt-voice-view[data-hidden="true"] > * { visibility: hidden; }
.dt-voice-shot { position: absolute; inset: 0; }
.dt-voice-shot img { display: block; width: 100%; height: 100%; user-select: none; }
.dt-voice-shot-wait { position: absolute; inset: 0; background: var(--rt-bg-hover); animation: rt-fade 200ms var(--rt-ease); }
.dt-voice-shot svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
/* OUTLINE_ALPHA in figure-compose.ts draws the copied figure the same. */
.dt-voice-mark {
  fill: color-mix(in srgb, var(--rt-accent) 8%, transparent); stroke: color-mix(in srgb, var(--rt-accent) 70%, transparent);
  transition: fill 120ms var(--rt-ease);
}
.dt-voice-arrow { fill: none; stroke: var(--rt-accent); stroke-linecap: round; stroke-linejoin: round; }
.dt-voice-develop { position: absolute; inset: 0; width: 100%; height: 100%; color: var(--rt-accent); pointer-events: none; }
/* Until the card knows whether it lands, its picture waits, so a developing one never flashes in whole first. */
.dt-voice-view:is([data-develop="deciding"], [data-develop="developing"]) .dt-voice-shot { visibility: hidden; }
.dt-voice-view[data-develop="developing"]::before {
  content: ""; position: absolute; inset: 0;
  background:
    radial-gradient(34% 46% at var(--focus-x) var(--focus-y), color-mix(in oklab, var(--rt-accent) 55%, #ffe2c2), transparent),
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
.dt-voice-view:is([data-develop="drawn"], [data-develop="fade"], [data-develop="plain"]) .dt-voice-arrow {
  stroke-dasharray: 1; animation: dt-voice-trace 300ms var(--rt-ease) 200ms backwards;
}
@keyframes dt-voice-trace { from { stroke-dashoffset: 1; } }
@keyframes dt-voice-tint { from { fill-opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .dt-voice-view::before, .dt-voice-view :is(.dt-voice-mark, .dt-voice-arrow) { animation: none; }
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
/* A ghost button on the picture itself. Its cross inverts the pixels under it, so it reads on a light or a dark screenshot.
   The blend sits on the cross, not the button: the button's focus ring keeps the accent. The button gets no opacity,
   filter or transform, which would isolate the cross from the picture it inverts. */
.dt-shot-viewer-close {
  position: absolute; top: 8px; right: 8px; display: flex; align-items: center; justify-content: center;
  width: 36px; height: 36px; border-radius: var(--rt-pill); color: #fff; pointer-events: auto;
}
/* Its hover disc inverts too, so it shows on white as on black; the cross, set above it, inverts the disc in turn. */
.dt-shot-viewer-close::before {
  content: ""; position: absolute; inset: 0; border-radius: inherit; background: #fff; opacity: 0; mix-blend-mode: difference;
  transition: opacity 120ms var(--rt-ease);
}
.dt-shot-viewer-close svg { position: relative; width: 20px; height: 20px; mix-blend-mode: difference; transition: opacity 200ms var(--rt-ease) 120ms; }
.dt-shot-viewer-close:active::before { opacity: 0.32; }
${HOVER_CAPABLE} {
  .dt-shot-viewer-close:hover::before { opacity: 0.22; }
}
/* It rides the morph with the picture, and shows once the picture has landed. */
.dt-shot-viewer-frame:is([data-morph="from"], [data-morph="out"]) .dt-shot-viewer-close svg { opacity: 0; transition-delay: 0s; transition-duration: 100ms; }
@starting-style { .dt-shot-viewer[open] .dt-shot-viewer-close svg { opacity: 0; } }
.dt-shot-viewer[data-closing="true"] .dt-shot-viewer-hit { opacity: 0; transition-duration: 160ms; transition-timing-function: var(--rt-ease-exit); }
.dt-shot-viewer-frame {
  position: relative; z-index: 1; display: block; overflow: hidden; border-radius: 6px; box-shadow: 0 24px 64px rgb(0 0 0 / 45%); pointer-events: none;
  transform-origin: 0 0;
  transition: translate 280ms var(--rt-ease-spring), scale 280ms var(--rt-ease-spring), border-radius 280ms var(--rt-ease), box-shadow 280ms var(--rt-ease);
}
/* At the figure's place it takes the figure's look: its curve, divided by the scale that shrinks it, and no shadow. */
.dt-shot-viewer-frame:is([data-morph="from"], [data-morph="out"]) {
  translate: var(--morph-x) var(--morph-y); scale: var(--morph-scale);
  border-radius: calc(${FIGURE_RADIUS} / var(--morph-scale)); box-shadow: 0 24px 64px rgb(0 0 0 / 0%);
}
.dt-shot-viewer-frame[data-morph="from"] { transition: none; }
.dt-shot-viewer-frame[data-morph="out"] { transition-duration: 200ms; }
@media (prefers-reduced-motion: reduce) {
  .dt-shot-viewer-frame { transition: none; }
}
`;
