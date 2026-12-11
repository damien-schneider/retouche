import { HOVER_CAPABLE } from "../../../styles/tokens";

export const RECORDING_MARKS = [
  '[data-phase="recording"] .dt-voice-live-stop',
  '[data-phase="recording"] .dt-voice-rec',
] as const;

export const RECORDING_MARK = RECORDING_MARKS.join(", ");

export const LIVE_STYLES = `
.dt-voice-toggle { display: inline-flex; align-items: center; gap: 2px; }
.dt-voice-main { position: relative; }
.dt-voice-toggle .dt-count { background: var(--rt-text-muted); color: var(--rt-bg); }
.dt-voice-alert {
  position: absolute; top: 4px; right: 4px; width: 8px; height: 8px;
  border-radius: 50%; background: var(--rt-error); box-shadow: 0 0 0 2px var(--rt-bg);
  animation: rt-swap 200ms var(--rt-ease);
}
.dt-voice-toggle[data-place="panel"] .dt-count { position: static; min-width: 0; height: auto; padding: 0; background: none; box-shadow: none; color: var(--rt-text-faint); font-size: 12px; }
/* On the bar, Session becomes a red pill beside Stop. In the panel it stays a tab: the dot and the meter tell it is live, and the dock holds the controls. */
.dt-voice-toggle[data-live="true"] .dt-voice-main { gap: 8px; }
.dt-voice-toggle[data-place="bar"][data-live="true"] .dt-voice-main {
  width: auto; padding: 0 12px 0 11px;
  background: color-mix(in srgb, var(--rt-error) 10%, transparent); color: var(--rt-text);
  font-size: 12px; font-weight: 550;
}
.dt-voice-stop { color: var(--rt-error-ink); }
.dt-voice-toggle[data-place="bar"][data-live="true"][data-phase="recording"] .dt-voice-main {
  background: color-mix(in srgb, var(--rt-error) 15%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--rt-error) 40%, transparent);
}
.dt-voice-rec { width: 8px; height: 8px; flex: none; border-radius: 50%; background: var(--rt-error); }
[data-phase="recording"] .dt-voice-rec { animation: dt-voice-rec 1.6s var(--rt-ease) infinite; }
@keyframes dt-voice-rec {
  from { box-shadow: 0 0 0 0 color-mix(in srgb, var(--rt-error) 60%, transparent); }
  to { box-shadow: 0 0 0 6px color-mix(in srgb, var(--rt-error) 0%, transparent); }
}
[data-phase="paused"] .dt-voice-rec { background: var(--rt-text-faint); }
.dt-voice-clock { display: inline-flex; font-variant-numeric: tabular-nums; letter-spacing: 0; }
/* A changed figure rises in from a blur while the one it replaces, drawn from data-was, rises out into one. */
.dt-voice-figure { position: relative; display: inline-block; }
.dt-voice-figure[data-was] > span { display: inline-block; animation: dt-voice-figure-in 280ms var(--rt-ease) both; }
.dt-voice-figure[data-was]::after {
  content: attr(data-was); position: absolute; inset: 0; pointer-events: none;
  animation: dt-voice-figure-out 280ms var(--rt-ease) both;
}
@keyframes dt-voice-figure-in { from { opacity: 0; translate: 0 45%; filter: blur(3px); } }
@keyframes dt-voice-figure-out { to { opacity: 0; translate: 0 -45%; filter: blur(3px); } }
@media (prefers-reduced-motion: reduce) {
  .dt-voice-figure[data-was] > span { animation-name: dt-voice-aim-still; }
  .dt-voice-figure[data-was]::after { content: none; }
}
.dt-voice-paused { color: var(--rt-text-muted); }
.dt-voice-meter { display: inline-flex; align-items: center; gap: 2px; height: 14px; color: var(--rt-error-ink); }
.dt-voice-meter i {
  width: 2.5px; height: 14px; border-radius: 2px; background: currentColor;
  scale: 1 calc(.18 + var(--level, 0) * var(--reach, 1) * .82);
  transition: scale 90ms linear;
}
.dt-voice-meter i:nth-child(1), .dt-voice-meter i:nth-child(5) { --reach: .45; }
.dt-voice-meter i:nth-child(2), .dt-voice-meter i:nth-child(4) { --reach: .75; }
.dt-voice-ticker {
  display: inline-flex; justify-content: flex-end; width: 180px; overflow: hidden;
  color: var(--rt-text-muted); font-weight: 450; white-space: nowrap;
  mask-image: linear-gradient(to right, transparent, #000 24px);
}
.dt-voice-ticker > span { flex: none; }
.dt-voice-ticker[data-idle="true"] { justify-content: flex-start; color: var(--rt-text-faint); mask-image: none; }
.dt-voice-live { display: flex; flex-direction: column; gap: 4px; padding-block: 2px; }
.dt-voice-caption {
  margin: 0; color: var(--rt-text); font-size: 15px; font-weight: 500; line-height: 22px;
  letter-spacing: -.01em; text-wrap: pretty;
}
.dt-voice-caption[data-quiet="true"] { color: var(--rt-text-faint); }
.dt-voice-word { animation: dt-voice-word 260ms var(--rt-ease) backwards; }
@keyframes dt-voice-word { from { opacity: 0; filter: blur(6px); } }
.dt-voice-caret {
  display: inline-block; width: 2px; height: 18px; margin-inline: 1px 6px; vertical-align: -4px; border-radius: 1px;
  background: var(--rt-text);
  box-shadow: 0 0 calc(4px + var(--level, 0) * 14px) calc(.5px + var(--level, 0) * 2px) color-mix(in oklab, var(--rt-accent) 85%, #fff);
  transition: box-shadow 90ms linear;
}
.dt-voice-quiet { font-weight: 450; }
.dt-voice-live-meta {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 18px; margin: 0;
  color: var(--rt-text-faint); font-size: 12px; line-height: 18px;
}
.dt-voice-pointing { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dt-voice-pointing code {
  display: inline-block; vertical-align: bottom; color: var(--rt-text-muted); font-size: 11.5px;
  animation: dt-voice-aim 220ms var(--rt-ease) backwards;
}
@keyframes dt-voice-aim { from { opacity: 0; filter: blur(4px); } }
@keyframes dt-voice-aim-still { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .dt-voice-pointing code { animation-name: dt-voice-aim-still; }
}
.dt-voice-hold { flex: none; margin-inline-start: auto; }
.dt-voice-hold[data-held="true"] { color: var(--rt-text-muted); }
${HOVER_CAPABLE} {
  .dt-voice-toggle[data-place="bar"][data-live="true"] .dt-voice-main:hover { background: color-mix(in srgb, var(--rt-error) 16%, transparent); }
  .dt-voice-toggle[data-place="bar"][data-live="true"][data-phase="recording"] .dt-voice-main:hover { background: color-mix(in srgb, var(--rt-error) 22%, transparent); }
}
@media (max-width: 720px) {
  .dt-voice-ticker { display: none; }
}
`;
