import { HOVER_CAPABLE } from "../../styles/tokens";

export const FOLLOW_STYLES = `
.dt-voice-follow {
  display: flex; flex-direction: column; gap: 6px; margin: 0; transition: height 180ms var(--rt-ease);
}
.dt-voice-follow > * { flex-shrink: 0; }
.dt-voice-follow-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 26px; }
.dt-voice-follow-add { gap: 4px; height: 26px; margin-inline-end: -6px; padding: 0 8px; color: var(--rt-text-muted); font-weight: 400; }
.dt-voice-follow-field { display: flex; flex-direction: column; gap: 4px; }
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
.dt-voice-follow-pre { position: relative; }
.dt-voice-follow-pre > .dt-voice-copy {
  position: absolute; top: 4px; right: 4px; border-radius: calc(var(--rt-radius-row) - 4px);
  background: var(--rt-card); box-shadow: var(--rt-card-ring);
}
.dt-voice-follow[data-state="following"] { flex-direction: row; align-items: center; gap: 8px; min-height: var(--hit); color: var(--rt-text-muted); }
.dt-voice-follow-dot { flex: none; width: 6px; height: 6px; border-radius: 50%; background: var(--rt-added); }
.dt-voice-copy[data-variant="link"] { padding: 0 6px; color: var(--rt-accent-ink); }
.dt-voice-copy[data-variant="link"] > :first-child svg { display: none; }
.dt-voice-follow-state { display: flex; flex-wrap: wrap; gap: 2px 6px; margin: 0; color: var(--rt-text-muted); font-size: 12px; text-wrap: pretty; transition: color 140ms var(--rt-ease); }
.dt-voice-follow-state > :first-child { font-weight: 500; }
.dt-voice-follow-state[data-state="applied"] > :first-child { color: var(--rt-added); }
.dt-voice-follow-note { color: var(--rt-text); }
${HOVER_CAPABLE} {
  .dt-voice-follow-add:hover { color: var(--rt-text); }
  .dt-voice-follow-pre > .dt-voice-copy { opacity: 0; transition: opacity 120ms var(--rt-ease), background-color 120ms var(--rt-ease); }
  .dt-voice-follow-pre:is(:hover, :focus-within) > .dt-voice-copy { opacity: 1; }
}
`;
