import { themeTokens } from "../../theme";

export const Z_INDEX = {
  flashes: 2_147_482_900,
  dots: 2_147_483_000,
  pick: 2_147_483_300,
  notes: 2_147_483_450,
  surface: 2_147_483_600,
  wave: 2_147_483_620,
  card: 2_147_483_640,
  popups: 2_147_483_645,
} as const;

export const HOVER_CAPABLE = "@media (hover: hover) and (pointer: fine)";

export const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

export const TOKEN_STYLES = `
${themeTokens(".dt")}
:host {
  all: initial;
  pointer-events: auto;
  --hit: 30px;
  --hairline: 1px;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}
*, *::before, *::after { box-sizing: border-box; }
.dt { font-family: var(--rt-font); font-size: var(--rt-type-small); font-weight: var(--rt-weight-regular); line-height: 20px; letter-spacing: -.005em; color: var(--rt-text); font-synthesis-weight: none; }
.dt-popups { position: fixed; top: 0; left: 0; z-index: ${Z_INDEX.popups}; }
.dt-tip {
  --rise: -2px;
  width: max-content; background: var(--rt-tooltip); box-shadow: var(--rt-shadow-popover); color: var(--rt-tooltip-text);
  font-size: var(--rt-type-caption); font-weight: var(--rt-weight-medium); letter-spacing: 0; text-wrap: pretty; transition: opacity 140ms var(--rt-ease), translate 140ms var(--rt-ease);
}
.dt-tip[data-side="top"] { --rise: 2px; }
.dt-tip:is([data-starting-style], [data-ending-style]) { opacity: 0; translate: 0 var(--rise); }
.dt-tip[data-ending-style] { transition-duration: 90ms; transition-timing-function: var(--rt-ease-exit); }
.dt-info-button { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; color: var(--rt-text-faint); transition: color 120ms var(--rt-ease); }
.dt-info-button svg { width: 15px; height: 15px; }
.dt-info-tip { max-width: 248px; padding: 8px 12px; border-radius: var(--rt-radius-row); font-weight: var(--rt-weight-regular); line-height: 16px; text-align: start; }
.dt-info-tip code { background: rgb(249 249 225 / 14%); color: inherit; overflow-wrap: anywhere; }
.dt-popover {
  --rise: -4px;
  border-radius: var(--rt-radius-surface); background: var(--rt-bg); box-shadow: var(--rt-shadow-popover);
  color: var(--rt-text); outline: none; transform-origin: var(--transform-origin);
  transition: opacity 180ms var(--rt-ease), scale 180ms var(--rt-ease), translate 180ms var(--rt-ease);
}
.dt-popover[data-side="top"] { --rise: 4px; }
.dt-popover:is([data-starting-style], [data-ending-style]) { opacity: 0; scale: .98; translate: 0 var(--rise); }
.dt-popover[data-ending-style] { transition-duration: 120ms; transition-timing-function: var(--rt-ease-exit); }
button { margin: 0; padding: 0; border: 0; background: none; font: inherit; letter-spacing: inherit; color: inherit; touch-action: manipulation; }
:is(button, summary) { cursor: pointer; }
button:disabled { opacity: .35; cursor: not-allowed; }
:where(button) > * { transition: scale 120ms var(--rt-ease); }
:where(button:active:not(:disabled)) > * { scale: .96; }
svg { flex-shrink: 0; }
:focus-visible { outline: 2px solid var(--rt-accent); outline-offset: 2px; }
h2:focus-visible { outline: none; }
/* Retouche never sets type in a monospace font: code, keys and blocks read in the panel's own type. */
:where(code, kbd, pre, samp) { font: inherit; }
.dt-sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
[data-ghost], [data-ghost] *, [data-ghost] *::before, [data-ghost] *::after { animation: none !important; }
[data-ghost] *, [data-ghost] *::before, [data-ghost] *::after { transition: none !important; }
.icon-btn {
  display: inline-flex; align-items: center; justify-content: center;
  width: var(--hit); height: var(--hit); flex: none; border-radius: calc(var(--hit) / 3); color: var(--rt-text-muted);
  transition: color 120ms var(--rt-ease), background-color 120ms var(--rt-ease);
}
${HOVER_CAPABLE} {
  .icon-btn:not(:disabled):hover { background: var(--rt-bg-hover); color: var(--rt-text); }
  .dt-info-button:hover { color: var(--rt-text-muted); }
}
.icon-btn:active:not(:disabled) { background: var(--rt-bg-pressed); }
.ic-part { transform-box: fill-box; transform-origin: center; transition: opacity 160ms var(--rt-ease), scale 160ms var(--rt-ease), rotate 200ms var(--rt-ease), stroke-dashoffset 200ms var(--rt-ease); }
.ic-slash { stroke-dasharray: 23; stroke-dashoffset: 23; }
[aria-pressed="false"] .ic-slash { stroke-dashoffset: 0; }
[aria-pressed="false"] .ic-core { opacity: 0; scale: .4; }
.ic-pin { rotate: 40deg; }
[aria-pressed="true"] .ic-pin { rotate: 0deg; }
.ic-shade { transform-box: view-box; transform-origin: 12px 12px; }
[aria-pressed="true"] .ic-shade { rotate: 180deg; }
.glass {
  --elevation: var(--rt-shadow);
  isolation: isolate;
  box-shadow: 0 0 0 var(--hairline) var(--rt-glass-stroke), var(--elevation);
}
.glass::before {
  content: ""; position: absolute; inset: 0; z-index: -1; border-radius: inherit; background: var(--rt-bg); pointer-events: none;
  box-shadow: inset 0 1px 0 var(--rt-glass-highlight), inset 0 0 0 var(--hairline) var(--rt-glass-rim);
  transition: opacity 200ms var(--rt-ease), background-color 200ms var(--rt-ease), box-shadow 200ms var(--rt-ease);
}
@supports (backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)) {
  .glass::before { background: var(--rt-glass); -webkit-backdrop-filter: blur(24px) saturate(1.8); backdrop-filter: blur(24px) saturate(1.8); }
}
@media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
  .glass::before { background: var(--rt-bg); backdrop-filter: none; -webkit-backdrop-filter: none; }
}
@keyframes rt-fade { from { opacity: 0; } }
@keyframes rt-tick { from { opacity: 0; translate: 0 5px; filter: blur(2px); } }
@keyframes rt-swap { from { opacity: 0; scale: .5; filter: blur(3px); } }
@media (pointer: coarse) {
  :host { --hit: 44px; }
}
@media (min-resolution: 2dppx) {
  :host { --hairline: .5px; }
}
`;

export const REDUCED_MOTION_STYLES = `
@media ${REDUCED_MOTION} {
  *, *::before, *::after { animation: none !important; transition: none !important; }
  button, .dt-row, .dt-lens { transition: background-color 120ms linear, color 120ms linear !important; }
  .dt-flash { --pulse: 0 !important; opacity: 1 !important; }
  :is(.dt-body, .dt-rendered) { animation: dt-edge-top linear both, dt-edge-bottom linear both !important; animation-timeline: scroll(self), scroll(self) !important; animation-range: 0 var(--edge), calc(100% - var(--edge)) 100% !important; }
  .dt-body::before { animation: dt-edge-in linear both !important; animation-timeline: scroll(nearest) !important; animation-range: 0 var(--edge) !important; }
  .dt-body::after { animation: dt-edge-out linear both !important; animation-timeline: scroll(nearest) !important; animation-range: calc(100% - var(--edge)) 100% !important; }
  .dt-lens-strip { animation: dt-lens-edges linear both !important; animation-timeline: scroll(self inline) !important; }
  @supports (animation-timeline: scroll()) {
    .dt-expand-reach:not(:hover, :focus-within) { animation: dt-reach-start linear both !important; animation-timeline: --dt-code !important; animation-range: 0 16px !important; }
    [data-edge="below"] > .dt-expand-reach:not(:hover, :focus-within) { animation-name: dt-reach-end !important; animation-range: calc(100% - 16px) 100% !important; }
  }
  .dt-expand-pill { transition: opacity 120ms linear, background-color 120ms linear, color 120ms linear !important; translate: none !important; }
  :where(button:active:not(:disabled)) > * { scale: none; }
  .dt-outline, .dt-dot-chip, .dt-dot-chip::before, .dt-dot-chip span { transition: opacity 120ms linear !important; }
  .dt-toolbar, .dt-panel, .dt-dot, .dt-marker { transition: opacity 140ms linear !important; }
  .dt-dot, .dt-marker, .dt-dot-arrow { scale: none !important; }
  .dt-dot-pin { scale: var(--rest, 1) !important; }
  .dt-dot-pin, .dt-dot-arrow { transition: opacity 140ms linear !important; }
  .dt-surface[data-state="panel"] .dt-toolbar, .dt-surface[data-state="bar"] .dt-panel,
  .dt-page[data-dots="off"] .dt-dot, .dt-dot[data-out="true"], .dt-marker[data-out="true"] { transition: opacity 140ms linear, visibility 0s linear 140ms !important; }
}
`;
