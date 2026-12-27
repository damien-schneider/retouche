import { HOVER_CAPABLE, REDUCED_MOTION } from "../../../styles/tokens";

// The notch: a 36px circle around the 28px orb, with 10px fillets where it meets the top edge.
const NOTCH_PATH =
  "M0 0H5.1A10 10 0 0 1 14.86 7.83A36 36 0 0 0 85.14 7.83A10 10 0 0 1 94.9 0H100V48H0Z";
const NOTCH_IMAGE = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='48'%3E%3Cpath d='${NOTCH_PATH}'/%3E%3C/svg%3E")`;
const SIDE = "linear-gradient(#000 0 0)";
const DOCK_MASK = `${NOTCH_IMAGE} 50% 0 / 100px 48px no-repeat, ${SIDE} 0 0 / calc(50% - 49.5px) 100% no-repeat, ${SIDE} 100% 0 / calc(50% - 49.5px) 100% no-repeat, ${SIDE} 50% 100% / 100px calc(100% - 48px) no-repeat`;
const ORB_LIGHT = "color-mix(in srgb, var(--rt-accent) 40%, transparent)";
const RAISED = `[data-tray-open="true"]`;
// How open the dock is, 0 to 1. It glides on open and close while the anchors it scales follow layout at once.
// Shadow roots ignore @property, so the page registers it.
const DOCK_OPEN = "--retouche-dock-open";
export const DOCK_OPEN_PROPERTY = `@property ${DOCK_OPEN} { syntax: "<number>"; inherits: true; initial-value: 0; }`;
const OPEN = `var(${DOCK_OPEN})`;
// Where the dock's top edge sits in the row: its own top closed, the open tray's top raised.
const DOCK_TOP = `calc(anchor(--dock-tray top, 0px) * ${OPEN})`;

function besideBar(side: "left" | "right"): string {
  return `calc((anchor(--dock-bar ${side}) - var(--dock-pad)) * (1 - ${OPEN}))`;
}
// How far the notch dips below the dock's top edge.
const NOTCH_DEPTH = "36px";
// What a phone's sheet leaves an open tray: the panel, less its head, the 48px row and the 14px under it.
const BELOW_HEAD = "100cqh - var(--head-height) - 66px";
// How far the blur behind the dock, and behind the head above it, ramps into the conversation.
const BLUR_RAMP = "38px";

export const COMPOSER_STYLES = `
/* The dock rides the bottom of the conversation's scroll area: the conversation passes under it, and a wheel over it scrolls the conversation.
   Its own top padding replaces the body's bottom fade, so no blank band opens between the two.
   Its sides sit inside the panel's edge but outside the conversation's, so an open tray covers the conversation from side to side. */
.dt-body:has(> .dt-voice-composer) { --pad-bottom: 0px; }
.dt-voice-composer {
  position: sticky; bottom: 0; z-index: 2; display: flex; flex: none; flex-direction: column; gap: 8px;
  margin: auto -12px 0; padding: ${BLUR_RAMP} 8px 14px; pointer-events: none;
}
.dt-voice-composer > * { pointer-events: auto; }
.dt-voice-composer::before {
  content: ""; position: absolute; inset: 0; pointer-events: none;
  -webkit-backdrop-filter: blur(4px); backdrop-filter: blur(4px); mask-image: linear-gradient(transparent, #000 ${BLUR_RAMP});
}
/* The dock fades in with Session and out with its leaving view. Between two voice views it stays put instead:
   the leaving view's dock hides, and the arriving one shows at once. Its fade stays listed at no length,
   so it does not replay once the leaving view is gone. */
.dt-surface[data-state="panel"] .dt-panel .dt-body > .dt-voice-composer { animation: rt-fade 160ms var(--rt-ease) backwards; }
.dt-panel:has(> .dt-body[data-ghost] > .dt-voice-composer) > .dt-body:not([data-ghost]) > .dt-voice-composer { animation-duration: 0s; }
.dt-panel:has(> .dt-body:not([data-ghost]) > .dt-voice-composer) > .dt-body[data-ghost] > .dt-voice-composer { visibility: hidden; }
/* No fade mask on this body: Chrome leaves part of a masked scroller out of the dock's backdrop, so some text passed sharp under the blur.
   The head floats over its top the way the dock rides its bottom: the conversation runs on to the panel's edge, and the body's top blur
   covers the head and ramps out below it. --head-height comes from the panel, since the head's height depends on its rows.
   A leaving body's ghost keeps its composer, so only the live body lifts the head: leaving Session must not pull Review's content under it.
   The head still stays above the ghost, which fades out under it with its blur and mask. */
@supports (animation-timeline: scroll()) {
  .dt-panel:has(> .dt-body > .dt-voice-composer) > .dt-head { z-index: 3; }
  .dt-panel:has(> .dt-body:not([data-ghost]) > .dt-voice-composer) > .dt-head { position: absolute; inset: 0 0 auto; }
  .dt-body:has(> .dt-voice-composer) { --pad-top: calc(var(--head-height) + 4px); mask: none; scroll-padding-top: var(--head-height); }
  .dt-body:has(> .dt-voice-composer)::before {
    height: calc(var(--head-height) + ${BLUR_RAMP}); margin-bottom: calc(var(--pad-top) - var(--head-height) - ${BLUR_RAMP} - var(--gap));
    mask-image: linear-gradient(#000 var(--head-height), transparent);
  }
  .dt-body:has(> .dt-voice-composer)::after { display: none; }
  /* Behind the head, the conversation also fades out toward the panel's edge: gone under the tabs, back by the head's bottom.
     The mask sits on the content, a sibling of the dock rather than its ancestor, and slides with the scroll:
     its top stays on the panel's edge while its ramp ends on the head's bottom.
     It tracks position rather than moving anything, so neither reduced motion nor a leaving ghost's frozen animations may stop it.
     A mask also cuts what paints outside its box, like a card's ring: a transparent border carries the box out to the body's edge,
     and the content stays where it was. */
  .dt-body:has(> .dt-voice-composer) :is(.dt-voice-session, .dt-voice-history > *) {
    margin-inline: -12px; border-inline: 12px solid transparent;
    mask: linear-gradient(transparent calc(var(--head-height) / 2), #000 var(--head-height)) 0 100% / 100% calc(100% + var(--head-height)) no-repeat;
    animation: dt-under-head linear both !important; animation-timeline: view(block var(--head-height) 0px) !important;
    animation-range: exit-crossing 0% exit-crossing calc(100% + var(--head-height)) !important;
  }
  @keyframes dt-under-head { to { mask-size: 100% 0%; } }
}
/* A phone's open tray raises the orb onto the floating Copy. */
@media (max-width: 720px) {
  .dt-body:has([data-tray-open="true"]) .dt-voice-copy[data-variant="floating"] { visibility: hidden; }
}
.dt-voice-composer-controls > .dt-voice-reason { position: relative; z-index: 1; justify-content: center; text-align: center; }
/* The dock: a bar with the orb set in a notch cut into its top edge. Closed, it hugs the controls; an open tray widens it and raises the edge, notch and orb together.
   Its sides keep the pickers' top and bottom inset, so their pills sit concentric with its rounded ends. */
.dt-voice-composer-row {
  --dock-pad: calc((48px - var(--hit)) / 2);
  position: relative; z-index: 1; display: flex; justify-content: center; height: 48px; padding-inline: var(--dock-pad); anchor-scope: --dock-bar, --dock-tray;
}
.dt-voice-composer-controls { transition: ${DOCK_OPEN} 200ms var(--rt-ease-exit); }
.dt-voice-composer-controls${RAISED} { ${DOCK_OPEN}: 1; transition: ${DOCK_OPEN} 260ms var(--rt-ease-morph); }
/* Sized by the wider side: both sides take its width, so the pickers fill them evenly. The orb sits over the middle column. */
.dt-voice-composer-bar { display: grid; grid-template-columns: 1fr 56px 1fr; align-items: center; column-gap: 12px; min-width: 0; anchor-name: --dock-bar; }
.dt-voice-composer-end { grid-column: 3; }
.dt-voice-tray-host { display: contents; }
/* A browser without anchors keeps the dock across the row, and the orb on its edge. */
.dt-voice-dock {
  position: absolute; inset: 0; z-index: -1; pointer-events: none; border-radius: 24px;
  top: ${DOCK_TOP}; left: ${besideBar("left")}; right: ${besideBar("right")};
  -webkit-mask: ${DOCK_MASK}; mask: ${DOCK_MASK};
  background:
    radial-gradient(circle 64px at 50% 0, ${ORB_LIGHT}, transparent), linear-gradient(var(--rt-dock-edge), var(--rt-dock-edge)),
    linear-gradient(var(--rt-glass-highlight), transparent 24px), var(--rt-dock);
}
/* The fill sits 1px under the dock's top and a hairline inside its sides, concentric at the bottom. Between them, light catches the top edge
   and the notch, and thins around the corners like the tab's inset highlight. It lies over the dock's own color, the way an inset shadow
   lies over its box, and is gone by the end of the corners' curve. */
.dt-voice-dock-fill {
  position: absolute; inset: 1px var(--hairline) var(--hairline); border-radius: calc(24px - var(--hairline));
  -webkit-mask: ${DOCK_MASK}; mask: ${DOCK_MASK}; background: var(--rt-dock);
}
.dt-voice-composer-bar > .dt-voice-orb { position: absolute; top: -28px; top: calc(${DOCK_TOP} - 28px); left: calc(50% - 28px); }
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
/* The dock tray holds its sections one level deeper, inside the slot that swaps trays. */
.dt-voice-tray:not(.dt-voice-dock-tray) > * > *, .dt-voice-dock-tray > * > * > * { padding-inline: 8px; }
/* The tray already pads each line, so a link's text lines up with the labels without pulling into the gutter. */
.dt-voice-tray .dt-voice-add-key { margin-inline-start: 0; }
.dt-voice-tray .dt-voice-choice, .dt-voice-tray .dt-voice-listening { gap: 10px; padding-bottom: 4px; }
.dt-voice-orb {
  display: grid; place-items: center; width: 56px; height: 56px; padding: 0; border: 0; border-radius: 50%; background: none; color: #fff; cursor: pointer;
  transition: scale 220ms var(--rt-ease);
}
/* The layers are paint only: the live blob spreads into the bottom light, and must not carry the stop button's hit area there. */
.dt-voice-orb > * { grid-area: 1 / 1; pointer-events: none; }
.dt-voice-orb svg { position: relative; width: 22px; height: 22px; transition: opacity 160ms 80ms var(--rt-ease), scale 200ms 80ms var(--rt-ease); }
/* The glyph is printed on the ball's front, 28px out from its center: it rides the surface as the ball turns, and foreshortens with it. */
.dt-voice-orb > svg {
  width: 24px; height: 24px;
  transform:
    translate(calc(var(--orb-face-x, 0) * 28px), calc(var(--orb-face-y, 0) * -28px))
    rotateY(atan2(var(--orb-face-x, 0), var(--orb-face-z, 1))) rotateX(asin(var(--orb-face-y, 0)));
  filter: drop-shadow(.5px 1px 1px rgb(90 25 0 / 35%));
}
.dt-voice-orb-ball { display: block; width: 100%; height: 100%; border-radius: 50%; color: var(--rt-accent); }
.dt-voice-orb[data-drawn="true"]:not(:disabled) .dt-voice-orb-blob { background: none; }
.dt-voice-orb:disabled .dt-voice-orb-ball { display: none; }
.dt-voice-orb-blob {
  width: 56px; height: 56px; border-radius: 50%;
  /* Until the shader draws, the edge glow's palette in CSS: amber under the lamp, rose on the far side. */
  background:
    radial-gradient(60% 60% at 32% 24%, color-mix(in oklab, oklch(from var(--rt-accent) calc(l * 1.12) calc(c * .85) calc(h + 22)) 70%, #fff5eb), transparent 80%),
    radial-gradient(90% 90% at 80% 88%, oklch(from var(--rt-accent) calc(l * 1.02) c calc(h - 37)), transparent 75%),
    var(--rt-accent);
  /* The ball rises off the dock as the cursor nears: its shadow falls further and softer. */
  box-shadow:
    0 1px 2px rgb(0 0 0 / 14%),
    0 calc(6px + var(--orb-near, 0) * 4px) calc(14px + var(--orb-near, 0) * 8px) -6px color-mix(in srgb, var(--rt-accent) 40%, rgb(0 0 0 / 35%));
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
/* The tray fills the raised dock to its top edge: rows start below the notch, scroll up beside it, and are cut around the orb.
   Its sheet holds the height: it unrolls with the top edge, and glides to the next tray's height on a swap. */
.dt-voice-dock-reach { width: var(--anchor-width); }
.dt-voice-dock-sheet {
  display: flex; flex-direction: column; width: var(--anchor-width); height: var(--popup-height, auto);
  max-height: min(50vh + ${NOTCH_DEPTH}, 380px + ${NOTCH_DEPTH}, var(--available-height), ${BELOW_HEAD});
  outline: none; anchor-name: --dock-tray; -webkit-mask: ${DOCK_MASK}; mask: ${DOCK_MASK};
  clip-path: inset(0); transition: clip-path 260ms var(--rt-ease-morph), height 260ms var(--rt-ease-morph);
}
.dt-voice-dock-sheet:is([data-starting-style], [data-ending-style]) { clip-path: inset(100% 0 0); }
.dt-voice-dock-sheet[data-ending-style] { transition: clip-path 200ms var(--rt-ease-exit); }
.dt-voice-dock-tray { position: relative; min-height: 0; max-height: none; padding: calc(8px + ${NOTCH_DEPTH}) 6px 8px; color: var(--rt-text); }
/* Each tray's rows fade in after the sheet moves; on a swap, the last tray fades out over the next. */
.dt-voice-dock-tray > * { display: flex; flex-direction: column; gap: 10px; transition: opacity 160ms 80ms var(--rt-ease); }
.dt-voice-dock-tray > [data-previous] { left: 6px; right: 6px; }
.dt-voice-dock-tray > :is([data-starting-style], [data-ending-style]), .dt-voice-dock-sheet:is([data-starting-style], [data-ending-style]) .dt-voice-dock-tray > * {
  opacity: 0; transition: opacity 100ms var(--rt-ease-exit);
}
@media ${REDUCED_MOTION} {
  .dt-voice-composer-controls, .dt-voice-dock-sheet, .dt-voice-dock-tray > *, .dt-voice-orb-time { transition: none !important; }
  .dt-voice-dock-sheet:is([data-starting-style], [data-ending-style]) { clip-path: inset(0); }
}
${HOVER_CAPABLE} {
  .dt-voice-picker:enabled:hover { background: var(--rt-bg-hover); color: var(--rt-text); }
  /* Under reduced motion the ball doesn't follow the cursor, so hover alone lifts its shadow. */
  .dt-voice-orb:not(:disabled, .dt-voice-live-stop):hover .dt-voice-orb-blob { --orb-near: 1; }
  @media (prefers-reduced-motion: no-preference) {
    .dt-voice-orb:not(:disabled, .dt-voice-live-stop):hover:not(:active) { scale: 1.05; }
  }
  .dt-voice-live-stop:hover .dt-voice-orb-stop { background-color: color-mix(in oklab, var(--rt-error) 88%, #000); }
}
`;
