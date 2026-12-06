import { HOVER_CAPABLE } from "../../styles/tokens";

export const FEEDBACK_STYLES = `
.dt-voice-list { display: flex; flex-direction: column; gap: 10px; margin: 0; padding: 0; list-style: none; }
.dt-panel .dt-voice-list > [data-flip="to"] { transition: none; }
.dt-voice-card { --dt-card-inline: 14px; padding-inline: var(--dt-card-inline); }
.dt-voice-card h3 { margin: 0; font-size: 13px; font-weight: 600; letter-spacing: -.005em; text-wrap: pretty; }
.dt-voice-card[data-kind="passage"] { padding: 2px 0; background: none; box-shadow: none; }
.dt-voice-card[data-kind="passage"] h3 { font-size: 15px; font-weight: 500; line-height: 22px; letter-spacing: -.01em; }
.dt-voice-card[data-kind="passage"] q { quotes: none; }
.dt-voice-card > p { margin: 0; text-wrap: pretty; }
.dt-voice-card > footer { display: flex; flex-wrap: wrap; align-items: center; gap: 0 8px; min-height: var(--hit); margin: -4px -6px -4px 0; }
.dt-voice-card-tools { display: flex; align-items: center; gap: 2px; margin-left: auto; }
.dt-voice-copy { height: var(--hit); padding: 0 10px 0 8px; font-size: 12px; }
.dt-voice-copy svg { width: 14px; height: 14px; }
.dt-voice-copy[data-variant="icon"] { width: var(--hit); padding: 0; }
.dt-voice-copy > [data-failed="true"] svg { color: var(--rt-error-ink); }
.dt-voice-copy[aria-busy="true"] { opacity: .6; }
.dt-voice-meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; min-width: 0; margin: 0; color: var(--rt-text-faint); font-size: 12px; }
.dt-voice-meta time { font-variant-numeric: tabular-nums; }
.dt-voice-meta code { color: var(--rt-text-muted); font-size: 11.5px; overflow-wrap: anywhere; }
.dt-voice-card[data-landing] { animation: dt-voice-card-fill 360ms var(--rt-ease) 140ms backwards; }
.dt-voice-card[data-landing] > :not(h3) { animation: dt-voice-card-body 320ms var(--rt-ease) 240ms backwards; }
.dt-voice-card[data-landing] > :not(h3) + :not(h3) { animation-delay: 290ms; }
@keyframes dt-voice-card-fill { from { background-color: transparent; box-shadow: 0 0 0 1px transparent; } }
@keyframes dt-voice-card-body { from { opacity: 0; translate: 0 6px; } }
@media (prefers-reduced-motion: reduce) {
  .dt-voice-card[data-landing], .dt-voice-card[data-landing] > * { animation: none; }
}
${HOVER_CAPABLE} {
  .dt-voice-card-tools { opacity: 0; transition: opacity 120ms var(--rt-ease); }
  .dt-voice-card:is(:hover, :focus-within) .dt-voice-card-tools { opacity: 1; }
}
`;
