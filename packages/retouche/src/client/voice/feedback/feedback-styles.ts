import { HOVER_CAPABLE } from "../../styles/tokens";

export const FEEDBACK_STYLES = `
.dt-voice-list { display: flex; flex-direction: column; gap: 14px; margin: 0; padding: 0; list-style: none; }
.dt-panel .dt-voice-list > [data-flip="to"] { transition: none; }
.dt-voice-card { --dt-bubble: 18px; --dt-tail: 6px; display: flex; flex-direction: column; align-items: flex-start; gap: 4px; }
.dt-voice-card[data-kind="passage"] { align-items: flex-end; }
.dt-voice-card .dt-voice-bubble { max-width: 100%; padding: 9px 14px 10px; border-radius: var(--dt-bubble) var(--dt-bubble) var(--dt-bubble) var(--dt-tail); }
.dt-voice-card[data-kind="passage"] .dt-voice-bubble {
  max-width: 88%; border-radius: var(--dt-bubble) var(--dt-bubble) var(--dt-tail) var(--dt-bubble);
  background: var(--rt-bg-hover); box-shadow: none;
}
.dt-voice-card[data-kind="passage"] h3 { font-size: 14px; font-weight: 450; line-height: 21px; letter-spacing: -.006em; }
.dt-voice-card[data-kind="passage"] q { quotes: none; }
.dt-voice-bubble > p { margin: 0; text-wrap: pretty; }
.dt-voice-card > footer { display: flex; flex-wrap: wrap; align-items: center; gap: 0 6px; min-height: var(--hit); margin: -6px 0 -4px; padding-inline: 8px 0; }
.dt-voice-card[data-kind="passage"] > footer { flex-direction: row-reverse; padding-inline: 0 8px; }
.dt-voice-card-tools { display: flex; align-items: center; gap: 2px; }
.dt-voice-copy { height: var(--hit); padding: 0 10px 0 8px; font-size: 12px; }
.dt-voice-copy svg { width: 14px; height: 14px; }
.dt-voice-copy[data-variant="icon"] { width: var(--hit); padding: 0; }
.dt-voice-copy[data-variant="primary"] { background: var(--rt-primary); box-shadow: 0 1px 2px rgb(0 0 0 / 12%); color: var(--rt-primary-text); }
.dt-voice-copy[data-variant="primary"] svg { color: currentColor; }
.dt-voice-copy > [data-failed="true"] svg { color: var(--rt-error-ink); }
.dt-voice-copy[aria-busy="true"] { opacity: .6; }
.dt-voice-meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; min-width: 0; margin: 0; color: var(--rt-text-faint); font-size: 12px; }
.dt-voice-meta time { font-variant-numeric: tabular-nums; }
.dt-voice-meta code { color: var(--rt-text-muted); font-size: 11.5px; overflow-wrap: anywhere; }
.dt-voice-dismissed {
  display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-inline: 14px 0;
  color: var(--rt-text-muted); font-size: 13px;
}
.dt-voice-card[data-landing] .dt-voice-bubble { animation: dt-voice-card-fill 360ms var(--rt-ease) 140ms backwards; }
.dt-voice-card[data-landing] .dt-voice-bubble > :not(h3) { animation: dt-voice-card-body 320ms var(--rt-ease) 240ms backwards; }
.dt-voice-card[data-landing] .dt-voice-bubble > :not(h3) + :not(h3) { animation-delay: 290ms; }
.dt-voice-card[data-landing] > footer { animation: dt-voice-card-body 320ms var(--rt-ease) 340ms backwards; }
.dt-voice-card[data-landing] > .dt-voice-figure { animation: rt-fade 200ms var(--rt-ease) 60ms backwards; }
@keyframes dt-voice-card-fill { from { background-color: transparent; box-shadow: 0 0 0 1px transparent; } }
@keyframes dt-voice-card-body { from { opacity: 0; translate: 0 6px; } }
@media (prefers-reduced-motion: reduce) {
  .dt-voice-card[data-landing] :is(.dt-voice-bubble, .dt-voice-bubble > *, footer) { animation: none; }
}
${HOVER_CAPABLE} {
  .dt-voice-card-tools { opacity: 0; transition: opacity 120ms var(--rt-ease); }
  .dt-voice-card:is(:hover, :focus-within) .dt-voice-card-tools { opacity: 1; }
  .dt-voice-copy[data-variant="primary"]:hover { background: color-mix(in srgb, var(--rt-primary) 88%, var(--rt-bg)); }
}
`;
