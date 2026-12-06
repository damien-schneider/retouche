import { REDUCED_MOTION } from "../../styles/tokens";

export const FOLLOW_STYLES = `
.dt-voice-follow {
  display: flex; flex-direction: column; gap: 10px; margin: 0; transition: height 180ms var(--rt-ease);
}
.dt-voice-follow > * { flex-shrink: 0; }
.dt-voice-follow-lead { margin: 0; color: var(--rt-text-muted); text-wrap: pretty; }
.dt-voice-follow-context {
  min-height: 36px; max-height: 140px; padding: 8px 10px; border: 0; border-radius: var(--rt-radius-row); resize: none;
  field-sizing: content; background: var(--rt-bg-subtle); color: var(--rt-text); font: inherit; line-height: 18px;
}
.dt-voice-follow-context::placeholder { color: var(--rt-text-faint); }
.dt-voice-follow-offer { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }
.dt-voice-follow-offer .dt-voice-fold-toggle { margin-inline: auto -6px; }
.dt-voice-follow-text { display: flex; flex-direction: column; gap: 4px; margin: 2px 0 8px; }
.dt-voice-follow-text figcaption { color: var(--rt-text-faint); font-size: 12px; line-height: 16px; }
.dt-voice-follow-text pre {
  max-height: 180px; margin: 0; padding: 8px 10px; overflow: auto; border-radius: var(--rt-radius-row);
  background: var(--rt-bg-subtle); color: var(--rt-text); font: 11.5px/17px var(--rt-font-mono);
  white-space: pre-wrap; overflow-wrap: anywhere; scrollbar-width: thin; scrollbar-color: var(--rt-border) transparent;
}
.dt-voice-follow:is([data-state="following"], [data-state="waiting"]) { flex-direction: row; align-items: center; gap: 8px; min-height: var(--hit); color: var(--rt-text-muted); }
.dt-voice-follow-dot { flex: none; width: 6px; height: 6px; border-radius: 50%; background: var(--rt-added); }
[data-state="waiting"] > .dt-voice-follow-dot { background: var(--rt-text-faint); animation: dt-follow-wait 1.4s var(--rt-ease) infinite alternate; }
@keyframes dt-follow-wait { to { opacity: .3; } }
@media ${REDUCED_MOTION} { [data-state="waiting"] > .dt-voice-follow-dot { animation: none; } }
.dt-voice-follow-section {
  display: flex; flex-direction: column; gap: 8px; padding: 12px; border-radius: var(--rt-radius-card);
  background: var(--rt-card); box-shadow: var(--rt-card-ring);
}
.dt-voice-follow-state { display: flex; flex-wrap: wrap; gap: 2px 6px; margin: 0; color: var(--rt-text-muted); font-size: 12px; text-wrap: pretty; transition: color 140ms var(--rt-ease); }
.dt-voice-follow-state > :first-child { font-weight: 500; }
.dt-voice-follow-state[data-state="applied"] > :first-child { color: var(--rt-added); }
.dt-voice-follow-note { color: var(--rt-text); }
`;
