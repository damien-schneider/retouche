import { HOVER_CAPABLE } from "../../../../styles/tokens";

export const ORB_STYLES = `
.dt-voice-orb {
  display: grid; place-items: center; width: 56px; height: 56px; padding: 0; border: 0; border-radius: 50%; background: none; color: #fff; cursor: pointer;
  transition: scale 220ms var(--rt-ease);
}
/* The layers are paint only: the live blob spreads into the bottom light, and must not carry the stop button's hit area there. */
.dt-voice-orb > * { grid-area: 1 / 1; pointer-events: none; }
.dt-voice-orb svg { position: relative; width: 22px; height: 22px; transition: opacity 160ms 80ms var(--rt-ease), scale 200ms 80ms var(--rt-ease); }
/* The glyph is printed on the ball's front, half the ball out from its center: it rides the surface as the ball turns, and foreshortens with it. */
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
${HOVER_CAPABLE} {
  /* Under reduced motion the ball doesn't follow the cursor, so hover alone lifts its shadow. */
  .dt-voice-orb:not(:disabled, .dt-voice-live-stop):hover .dt-voice-orb-blob { --orb-near: 1; }
  @media (prefers-reduced-motion: no-preference) {
    .dt-voice-orb:not(:disabled, .dt-voice-live-stop):hover:not(:active) { scale: 1.05; }
  }
  .dt-voice-live-stop:hover .dt-voice-orb-stop { background-color: color-mix(in oklab, var(--rt-error) 88%, #000); }
}
`;
