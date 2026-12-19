import { HOVER_CAPABLE, REDUCED_MOTION } from "../../styles/tokens";

export const FOLLOW_STYLES = `
.dt-voice-follow {
  display: flex; flex-direction: column; gap: 10px; margin: 0; transition: height 180ms var(--rt-ease);
}
.dt-voice-follow > * { flex-shrink: 0; }
.dt-voice-follow-context {
  min-height: 36px; max-height: 140px; padding: 8px 10px; border: 0; border-radius: var(--rt-radius-row); resize: none;
  field-sizing: content; background: var(--rt-bg-subtle); color: var(--rt-text); font: inherit; line-height: 18px;
}
.dt-voice-follow-context::placeholder { color: var(--rt-text-faint); }
.dt-voice-follow-offer { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }
.dt-voice-follow-offer .dt-voice-fold-toggle { margin-inline: auto -6px; }
.dt-voice-follow-preview { display: flex; flex-direction: column; gap: 8px; }
.dt-voice-follow-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.dt-voice-follow-fast {
  display: inline-flex; flex: none; align-items: center; gap: 4px; height: var(--hit); padding: 0 10px 0 8px;
  border-radius: var(--rt-radius-xs); color: var(--rt-text-muted); font-size: var(--rt-type-caption); font-weight: var(--rt-weight-medium);
  transition: background-color 120ms var(--rt-ease), color 120ms var(--rt-ease);
}
.dt-voice-follow-fast svg { width: 14px; height: 14px; }
.dt-voice-follow-fast[aria-pressed="true"] { background: color-mix(in srgb, var(--rt-accent) 14%, transparent); color: var(--rt-accent-ink); }
.dt-voice-follow-fast[aria-pressed="true"] path { fill: currentColor; }
${HOVER_CAPABLE} { .dt-voice-follow-fast[aria-pressed="false"]:hover { background: var(--rt-bg-hover); color: var(--rt-text); } }
.dt-voice-follow-text { display: flex; flex-direction: column; gap: 4px; margin: 2px 0 8px; }
.dt-voice-follow-text figcaption { color: var(--rt-text-faint); font-size: 12px; line-height: 16px; }
.dt-voice-follow-text pre {
  max-height: 180px; margin: 0; padding: 8px 10px; overflow: auto; border-radius: var(--rt-radius-row);
  background: var(--rt-bg-subtle); color: var(--rt-text); font: 12px/17px var(--rt-font);
  white-space: pre-wrap; overflow-wrap: anywhere; scrollbar-width: thin; scrollbar-color: var(--rt-border) transparent;
}
.dt-voice-follow:is([data-state="following"], [data-state="waiting"]) { flex-direction: row; align-items: center; gap: 8px; min-height: var(--hit); color: var(--rt-text-muted); }
.dt-voice-follow-dot { flex: none; width: 6px; height: 6px; border-radius: 50%; background: var(--rt-added); }
[data-state="waiting"] > .dt-voice-follow-dot { background: var(--rt-text-faint); animation: dt-follow-wait 1.4s var(--rt-ease) infinite alternate; }
@keyframes dt-follow-wait { to { opacity: .3; } }
@media ${REDUCED_MOTION} { [data-state="waiting"] > .dt-voice-follow-dot { animation: none; } }
.dt-voice-follow-section { margin-top: 6px; }
.dt-voice-follow-state { display: flex; flex-wrap: wrap; gap: 2px 6px; margin: 0; color: var(--rt-text-muted); font-size: 12px; text-wrap: pretty; transition: color 140ms var(--rt-ease); }
.dt-voice-follow-state > :first-child { font-weight: 500; }
.dt-voice-follow-state[data-state="applied"] > :first-child { color: var(--rt-added); }
.dt-voice-follow-note { color: var(--rt-text); }
`;
