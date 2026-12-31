export const GLOW_STYLES = `.dt-voice-glow { position: absolute; inset: auto 0 0; height: 50%; pointer-events: none; }
.dt-voice-glow-canvas { position: absolute; color: var(--rt-accent); pointer-events: none; }
.dt-voice-glow::before {
  content: ""; position: absolute; inset: auto 0 0; height: 72px;
  background: radial-gradient(70% 100% at 50% 100%, color-mix(in srgb, var(--rt-accent) 50%, transparent), transparent);
  opacity: 0; transition: opacity 200ms var(--rt-ease-exit);
}
.dt-voice-glow[data-on="true"]::before { opacity: calc(.35 + var(--level, 0) * .65); transition: opacity 160ms var(--rt-ease); }
.dt-voice-glow[data-drawn="true"]::before { display: none; }`;
