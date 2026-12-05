import { HOVER_CAPABLE } from "../../../styles/tokens";

export const COMPOSER_STYLES = `
.dt-voice-composer { display: flex; flex: none; flex-direction: column; gap: 8px; padding: 8px 16px 14px; }
.dt-voice-composer .dt-voice-reason { position: relative; z-index: 1; justify-content: center; text-align: center; }
.dt-voice-composer-row { position: relative; z-index: 1; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; }
.dt-voice-composer-clock {
  display: inline-flex; align-items: center; gap: 8px; color: var(--rt-text);
  font-family: var(--rt-font-mono); font-size: 13px; font-weight: 500;
}
.dt-voice-composer-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--rt-error); transition: background-color 160ms var(--rt-ease); }
[data-phase="paused"] .dt-voice-composer-dot { background: var(--rt-text-faint); }
.dt-voice-composer-start { display: inline-flex; align-items: center; gap: 4px; min-width: 0; }
.dt-voice-composer-end { display: inline-flex; justify-content: flex-end; min-width: 0; }
.dt-voice-picker {
  display: inline-flex; align-items: center; gap: 6px; min-width: 0; max-width: 100%; height: 32px; padding: 0 8px;
  border-radius: var(--rt-pill); color: var(--rt-text-muted); font-weight: 500; transition: background-color 120ms var(--rt-ease), color 120ms var(--rt-ease);
}
.dt-voice-picker > svg { flex: none; width: 16px; height: 16px; }
.dt-voice-picker > svg:last-child { width: 14px; height: 14px; transition: rotate 160ms var(--rt-ease); }
.dt-voice-picker[aria-expanded="true"] { background: var(--rt-bg-hover); color: var(--rt-text); }
.dt-voice-picker[aria-expanded="true"] > svg:last-child { rotate: 180deg; }
.dt-voice-picker-label { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.dt-voice-composer-controls { display: flex; flex-direction: column; gap: 8px; }
.dt-voice-tray {
  display: flex; flex-direction: column; gap: 10px; width: var(--anchor-width); max-height: min(50vh, 380px, var(--available-height)); padding: 6px;
  overflow-y: auto; overscroll-behavior: contain; border-radius: var(--rt-radius-card); background: linear-gradient(var(--rt-card), var(--rt-card)) var(--rt-bg);
  box-shadow: inset 0 0 0 var(--hairline) var(--rt-glass-rim), 0 0 0 var(--hairline) var(--rt-glass-stroke), var(--rt-shadow);
  outline: none; transform-origin: var(--transform-origin);
  transition: opacity 180ms var(--rt-ease), scale 180ms var(--rt-ease), translate 180ms var(--rt-ease);
}
.dt-voice-tray:is([data-starting-style], [data-ending-style]) { opacity: 0; scale: .98; translate: 0 4px; }
.dt-voice-tray[data-ending-style] { transition-duration: 120ms; transition-timing-function: var(--rt-ease-exit); }
.dt-voice-tray > * > :not(.dt-voice-rows) { padding-inline: 8px; }
.dt-voice-tray .dt-voice-choice, .dt-voice-tray .dt-voice-listening { gap: 10px; padding-bottom: 4px; }
.dt-voice-orb { display: grid; place-items: center; width: 56px; height: 56px; padding: 0; border: 0; border-radius: 50%; background: none; color: #fff; cursor: pointer; }
.dt-voice-orb > * { grid-area: 1 / 1; }
.dt-voice-orb svg { position: relative; width: 22px; height: 22px; transition: opacity 160ms 80ms var(--rt-ease), scale 200ms 80ms var(--rt-ease); }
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
${HOVER_CAPABLE} {
  .dt-voice-picker:hover { background: var(--rt-bg-hover); color: var(--rt-text); }
  .dt-voice-orb:not(:disabled, .dt-voice-live-stop):hover .dt-voice-orb-blob { box-shadow: 0 12px 26px -8px color-mix(in srgb, var(--rt-accent) 90%, transparent), inset 0 1px 0 rgb(255 255 255 / 30%); }
  .dt-voice-live-stop:hover .dt-voice-orb-stop { background-color: color-mix(in oklab, var(--rt-error) 88%, #000); }
}
`;
