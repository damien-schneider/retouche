import { HOVER_CAPABLE, REDUCED_MOTION } from "../../../styles/tokens";

// The notch: a 36px circle around the 28px orb, with 10px fillets where it meets the top edge.
const NOTCH_PATH =
  "M0 0H5.1A10 10 0 0 1 14.86 7.83A36 36 0 0 0 85.14 7.83A10 10 0 0 1 94.9 0H100V48H0Z";
const NOTCH_IMAGE = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='48'%3E%3Cpath d='${NOTCH_PATH}'/%3E%3C/svg%3E")`;
const SIDE = "linear-gradient(#000 0 0)";
const DOCK_MASK = `${NOTCH_IMAGE} 50% 0 / 100px 48px no-repeat, ${SIDE} 0 0 / calc(50% - 49.5px) 100% no-repeat, ${SIDE} 100% 0 / calc(50% - 49.5px) 100% no-repeat, ${SIDE} 50% 100% / 100px calc(100% - 48px) no-repeat`;
const ORB_LIGHT = "color-mix(in srgb, var(--rt-accent) 40%, transparent)";
// Taller than any tray: the dock's top edge rises inside this reach.
const DOCK_REACH = "100vh";
const DOCK_RISE = "var(--dock-rise, 0px)";
// How far the dock shape sits below its raised position.
const DOCK_SINK = `calc(${DOCK_REACH} - ${DOCK_RISE})`;
const RAISED = `[data-tray-open="true"]`;
// The dock's layers: each frame clips its sides and bottom in place, and each frame's ::before carries the top edge and notch up.
const DOCK_LAYERS = [
  ".dt-voice-dock",
  ".dt-voice-dock::before",
  ".dt-voice-dock-fill",
  ".dt-voice-dock-fill::before",
];

function dockLayersIn(scope: string): string {
  return DOCK_LAYERS.map((layer) => `${scope} ${layer}`).join(", ");
}
// How far the notch dips below the dock's top edge.
const NOTCH_DEPTH = "36px";

export const COMPOSER_STYLES = `
.dt-voice-composer { display: flex; flex: none; flex-direction: column; gap: 8px; padding: 38px 16px 14px; }
.dt-voice-composer .dt-voice-reason { position: relative; z-index: 1; justify-content: center; text-align: center; }
/* The dock: a bar with the orb set in a notch cut into its top edge. Closed, it hugs the controls; an open tray widens it and raises the edge, notch and orb together.
   Its sides keep the pickers' top and bottom inset, so their pills sit concentric with its rounded ends. */
.dt-voice-composer-row {
  --dock-pad: calc((48px - var(--hit)) / 2);
  position: relative; z-index: 1; display: flex; justify-content: center; height: 48px; padding-inline: var(--dock-pad);
  --dock-side: max(var(--dock-fit, 0px) - var(--dock-pad), 0px);
}
${RAISED} .dt-voice-composer-row { --dock-side: 0px; }
/* Sized by the wider side: both sides take its width, so the pickers fill them evenly. */
.dt-voice-composer-bar { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; column-gap: 12px; min-width: 0; }
/* The bottom and sides stay put; only the ::before layers travel, so the top edge never tears from the bottom mid-rise. */
.dt-voice-dock {
  position: absolute; inset: auto 0 0; z-index: -1; height: calc(48px + ${DOCK_REACH}); pointer-events: none;
  clip-path: inset(0 var(--dock-side) 0 round 24px);
}
.dt-voice-dock-fill { position: absolute; inset: 0 0 var(--hairline); clip-path: inset(0 calc(var(--dock-side) + var(--hairline)) 0 round 23px); }
/* Two copies of the dock's top: the rim behind, the fill 1px lower, so light catches the top edge and the notch. */
.dt-voice-dock::before, .dt-voice-dock-fill::before {
  content: ""; position: absolute; inset: 0; -webkit-mask: ${DOCK_MASK}; mask: ${DOCK_MASK}; translate: 0 ${DOCK_SINK};
}
.dt-voice-dock::before {
  clip-path: inset(0 var(--dock-side) 0 round 24px);
  background: radial-gradient(circle 64px at 50% 0, ${ORB_LIGHT}, transparent), linear-gradient(var(--rt-dock-edge), var(--rt-dock-edge)), linear-gradient(var(--rt-glass-highlight), var(--rt-glass-rim));
}
.dt-voice-dock-fill::before { top: 1px; clip-path: inset(0 calc(var(--dock-side) + var(--hairline)) 0 round 23px); background: var(--rt-dock); }
${dockLayersIn("[data-fitted]")} { transition: translate 200ms var(--rt-ease-exit), clip-path 200ms var(--rt-ease-exit); }
${dockLayersIn(`${RAISED} [data-fitted]`)} { transition: translate 260ms var(--rt-ease-morph), clip-path 260ms var(--rt-ease-morph); }
.dt-voice-composer-bar > .dt-voice-orb {
  align-self: start; margin-top: -28px; translate: 0 calc(-1 * ${DOCK_RISE}); transition: translate 200ms var(--rt-ease-exit);
}
${RAISED} .dt-voice-composer-bar > .dt-voice-orb { transition: translate 260ms var(--rt-ease-morph); }
/* The time sits in the notch's bowl under the stop square, rising in after it. */
.dt-voice-orb-time {
  translate: 0 31px; color: var(--rt-text-muted); font-size: 11px; font-weight: 600; letter-spacing: .01em;
  opacity: 0; transition: opacity 100ms var(--rt-ease-exit), translate 140ms var(--rt-ease-exit);
}
.dt-voice-live-stop .dt-voice-orb-time { opacity: 1; translate: 0 25px; transition: opacity 200ms 80ms var(--rt-ease), translate 240ms 80ms var(--rt-ease); }
/* Each side's controls sit the same distance from the orb; its picker fills what the side has left. */
.dt-voice-composer-start, .dt-voice-composer-end { display: flex; align-items: center; gap: 4px; min-width: 0; }
:is(.dt-voice-composer-start, .dt-voice-composer-end) > .dt-voice-picker { flex: 1; justify-content: center; }
.dt-voice-picker {
  display: inline-flex; align-items: center; gap: 6px; min-width: 0; max-width: 100%; height: var(--hit); padding: 0 8px;
  border-radius: var(--rt-pill); color: var(--rt-text-muted); font-weight: 500; transition: background-color 120ms var(--rt-ease), color 120ms var(--rt-ease);
}
.dt-voice-picker > svg { flex: none; width: 16px; height: 16px; }
.dt-voice-picker > svg:last-child { width: 14px; height: 14px; transition: rotate 160ms var(--rt-ease); }
.dt-voice-picker[aria-expanded="true"] { background: var(--rt-bg-hover); color: var(--rt-text); }
.dt-voice-picker[aria-expanded="true"] > svg:last-child { rotate: 180deg; }
.dt-voice-picker-label { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
/* Beside the orb on the narrowest phones, the label is what tells the pickers apart. */
@media (max-width: 359px) {
  .dt-voice-composer-row .dt-voice-picker > svg:first-child { display: none; }
}
.dt-voice-composer-controls { display: flex; flex-direction: column; gap: 8px; }
.dt-voice-tray {
  display: flex; flex-direction: column; gap: 10px; width: var(--anchor-width); max-height: min(50vh, 380px, var(--available-height)); padding: 6px;
  overflow-y: auto; overscroll-behavior: contain;
}
.dt-voice-tray > * > * { padding-inline: 8px; }
/* The tray already pads each line, so a link's text lines up with the labels without pulling into the gutter. */
.dt-voice-tray .dt-voice-add-key { margin-inline-start: 0; }
.dt-voice-tray .dt-voice-choice, .dt-voice-tray .dt-voice-listening { gap: 10px; padding-bottom: 4px; }
.dt-voice-orb { display: grid; place-items: center; width: 56px; height: 56px; padding: 0; border: 0; border-radius: 50%; background: none; color: #fff; cursor: pointer; }
/* The layers are paint only: the live blob spreads into the bottom light, and must not carry the stop button's hit area there. */
.dt-voice-orb > * { grid-area: 1 / 1; pointer-events: none; }
.dt-voice-orb svg { position: relative; width: 22px; height: 22px; transition: opacity 160ms 80ms var(--rt-ease), scale 200ms 80ms var(--rt-ease); }
/* The glyph sits on the ball: it leans toward the cursor with the light, and its shadow falls away from the light. */
.dt-voice-orb > svg {
  width: 24px; height: 24px;
  translate: calc(var(--orb-tilt-x, 0) * 4px) calc(var(--orb-tilt-y, 0) * -4px);
  filter: drop-shadow(calc((.45 - var(--orb-tilt-x, 0)) * 1.4px) calc((.75 + var(--orb-tilt-y, 0)) * 1.4px) 1.2px rgb(110 30 0 / 50%));
}
.dt-voice-orb-ball { display: block; width: 100%; height: 100%; color: var(--rt-accent); }
.dt-voice-orb[data-drawn="true"]:not(:disabled) .dt-voice-orb-blob { background: none; }
.dt-voice-orb:disabled .dt-voice-orb-ball { display: none; }
.dt-voice-orb-blob {
  width: 56px; height: 56px; border-radius: 50%;
  background:
    radial-gradient(70% 70% at 34% 26%, color-mix(in oklab, var(--rt-accent) 45%, #ffe2c2), transparent 72%),
    radial-gradient(80% 80% at 74% 86%, color-mix(in oklab, var(--rt-accent) 80%, var(--rt-error)), transparent 70%),
    var(--rt-accent);
  box-shadow: 0 10px 22px -8px color-mix(in srgb, var(--rt-accent) 75%, transparent), inset 0 1px 0 rgb(255 255 255 / 30%);
  transition: translate 240ms var(--rt-ease), scale 240ms var(--rt-ease), filter 240ms var(--rt-ease), opacity 120ms var(--rt-ease);
}
.dt-voice-orb-stop {
  position: relative; width: 24px; height: 24px; border-radius: 7px; background: var(--rt-error);
  box-shadow: 0 6px 14px -4px color-mix(in srgb, var(--rt-error) 75%, transparent), inset 0 1px 0 rgb(255 255 255 / 25%);
  opacity: 0; scale: .4;
  transition: opacity 100ms var(--rt-ease-exit), scale 140ms var(--rt-ease-exit), background-color 160ms var(--rt-ease);
}
.dt-voice-orb:not(.dt-voice-live-stop):active .dt-voice-orb-blob { scale: .94; }
.dt-voice-live-stop svg { opacity: 0; scale: .5; transition: opacity 100ms var(--rt-ease-exit), scale 140ms var(--rt-ease-exit); }
.dt-voice-live-stop .dt-voice-orb-blob {
  translate: 0 38px; scale: 7 .5; filter: blur(14px); opacity: 0;
  transition: translate 280ms var(--rt-ease), scale 280ms var(--rt-ease), filter 200ms var(--rt-ease), opacity 240ms 40ms var(--rt-ease);
}
.dt-voice-live-stop .dt-voice-orb-stop {
  opacity: 1; scale: 1;
  transition: opacity 160ms 60ms var(--rt-ease), scale 260ms 60ms var(--rt-ease-spring), background-color 160ms var(--rt-ease);
}
.dt-voice-live-stop:active .dt-voice-orb-stop { scale: .9; }
.dt-voice-orb:disabled { color: var(--rt-text-muted); cursor: default; }
.dt-voice-orb:disabled .dt-voice-orb-blob { background: var(--rt-bg-pressed); box-shadow: none; }
.dt-voice-glow { position: absolute; inset: auto 0 0; height: 50%; pointer-events: none; }
.dt-voice-glow-canvas { position: absolute; color: var(--rt-accent); pointer-events: none; }
.dt-voice-glow::before {
  content: ""; position: absolute; inset: auto 0 0; height: 72px;
  background: radial-gradient(70% 100% at 50% 100%, color-mix(in srgb, var(--rt-accent) 50%, transparent), transparent);
  opacity: 0; transition: opacity 200ms var(--rt-ease-exit);
}
.dt-voice-glow[data-on="true"]::before { opacity: calc(.35 + var(--level, 0) * .65); transition: opacity 160ms var(--rt-ease); }
.dt-voice-glow[data-drawn="true"]::before { display: none; }
/* The tray fills the raised dock to its top edge: rows start below the notch, scroll up beside it, and are cut around the orb. */
.dt-voice-dock-reach { -webkit-mask: ${DOCK_MASK}; mask: ${DOCK_MASK}; }
/* It unrolls with the top edge, then its rows fade in. */
.dt-voice-dock-tray {
  max-height: min(calc(50vh + ${NOTCH_DEPTH}), calc(380px + ${NOTCH_DEPTH}), var(--available-height)); padding: calc(8px + ${NOTCH_DEPTH}) 6px 8px;
  color: var(--rt-text); outline: none; clip-path: inset(0); transition: clip-path 260ms var(--rt-ease-morph);
}
.dt-voice-dock-tray:is([data-starting-style], [data-ending-style]) { clip-path: inset(100% 0 0); }
.dt-voice-dock-tray[data-ending-style] { transition: clip-path 200ms var(--rt-ease-exit); }
.dt-voice-dock-tray > * { transition: opacity 160ms 80ms var(--rt-ease); }
.dt-voice-dock-tray:is([data-starting-style], [data-ending-style]) > * { opacity: 0; transition: opacity 100ms var(--rt-ease-exit); }
@media ${REDUCED_MOTION} {
  ${dockLayersIn("")}, .dt-voice-composer-bar > .dt-voice-orb, .dt-voice-dock-tray, .dt-voice-orb-time { transition: none !important; }
  .dt-voice-dock-tray:is([data-starting-style], [data-ending-style]) { clip-path: inset(0); }
}
${HOVER_CAPABLE} {
  .dt-voice-picker:enabled:hover { background: var(--rt-bg-hover); color: var(--rt-text); }
  .dt-voice-orb:not(:disabled, .dt-voice-live-stop):hover .dt-voice-orb-blob { box-shadow: 0 12px 26px -8px color-mix(in srgb, var(--rt-accent) 90%, transparent), inset 0 1px 0 rgb(255 255 255 / 30%); }
  .dt-voice-live-stop:hover .dt-voice-orb-stop { background-color: color-mix(in oklab, var(--rt-error) 88%, #000); }
}
`;
