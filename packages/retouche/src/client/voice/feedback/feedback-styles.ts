import { HOVER_CAPABLE } from "../../styles/tokens";

// What was said keeps one type from the live caption to its passage bubble, so the text never resizes as it lands.
export const SAID_TYPE =
  "font-size: 14px; font-weight: 450; line-height: 21px; letter-spacing: -.006em;";

export const FEEDBACK_STYLES = `
.dt-voice-list { display: flex; flex-direction: column; gap: 14px; margin: 0; padding: 0; list-style: none; }
.dt-panel .dt-voice-list > [data-flip="to"] { transition: none; }
/* A card that lands from a draft or from the caption has its own entrance. */
.dt-voice-list > [data-arriving]:not(:has([data-landing])) { animation: dt-arrive 220ms var(--rt-ease) backwards; }
.dt-voice-card { --dt-bubble: 18px; --dt-tail: 6px; display: flex; flex-direction: column; align-items: flex-start; gap: 4px; }
.dt-voice-card[data-kind="passage"] { align-items: flex-end; }
/* What was said sits in a bubble; what the agent made of it reads as plain text under its picture. */
.dt-voice-bubble { display: flex; flex-direction: column; gap: 4px; max-width: 100%; padding: 4px 8px 0; }
.dt-voice-card[data-kind="passage"] .dt-voice-bubble {
  max-width: 88%; padding: 9px 14px 10px; border-radius: var(--dt-bubble) var(--dt-bubble) var(--dt-tail) var(--dt-bubble);
  background: var(--rt-bg-hover);
}
.dt-voice-card[data-kind="passage"] h3 { ${SAID_TYPE} }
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
.dt-voice-meta code { color: var(--rt-text-muted); overflow-wrap: anywhere; }
.dt-voice-dismissed {
  display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-inline: 14px 0;
  color: var(--rt-text-muted); font-size: 13px;
}
.dt-voice-card[data-kind="passage"][data-landing] .dt-voice-bubble { animation: dt-voice-card-fill 360ms var(--rt-ease) 60ms backwards; }
.dt-voice-card[data-landing] .dt-voice-attachment { animation: dt-voice-card-body 320ms var(--rt-ease) 200ms backwards; }
.dt-voice-card[data-landing] .dt-voice-bubble > :not(h3) { animation: dt-voice-card-body 320ms var(--rt-ease) 240ms backwards; }
.dt-voice-card[data-landing] .dt-voice-bubble > :not(h3) + :not(h3) { animation-delay: 290ms; }
.dt-voice-card[data-landing] > footer { animation: dt-voice-card-body 320ms var(--rt-ease) 340ms backwards; }
.dt-voice-card[data-landing] > .dt-voice-figure { animation: rt-fade 200ms var(--rt-ease) 60ms backwards; }
@keyframes dt-voice-card-fill { from { background-color: transparent; box-shadow: 0 0 0 1px transparent; } }
@keyframes dt-voice-card-body { from { opacity: 0; translate: 0 6px; } }
@media (prefers-reduced-motion: reduce) {
  .dt-voice-card[data-landing] :is(.dt-voice-bubble, .dt-voice-bubble > *, footer, .dt-voice-attachment) { animation: none; }
}
/* What a passage pointed at, stacked above it like attachments: the newest lies flat on top. */
.dt-voice-attachments { display: flex; flex-direction: column; align-items: flex-end; max-width: 88%; margin: 0 0 2px; padding: 0; list-style: none; }
.dt-voice-attachment {
  --fade: 16px;
  position: relative; display: flex; align-items: center; gap: 8px; width: fit-content; min-width: 168px; max-width: min(264px, 100%);
  padding: 6px var(--fade) 6px 6px; border-radius: 14px; background: var(--rt-card); box-shadow: var(--rt-card-ring); rotate: 1deg;
}
.dt-voice-attachment:nth-child(even) { rotate: -1deg; }
.dt-voice-attachment:last-child { rotate: none; }
/* The overlap and the tilt together stay inside a chip's padding, so no chip covers the text of the one under it. */
.dt-voice-attachment + .dt-voice-attachment { margin-top: -2px; }
.dt-voice-thumb { position: relative; flex: none; width: 32px; height: 32px; overflow: hidden; border-radius: 8px; background: var(--rt-bg-hover); }
.dt-voice-thumb::after { content: ""; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 1px var(--rt-border); }
.dt-voice-thumb img { position: absolute; max-width: none; height: auto; user-select: none; }
.dt-voice-thumb-mark { position: absolute; border: 1.5px solid var(--rt-accent); border-radius: 2px; }
.dt-voice-attachment-name { display: flex; flex-direction: column; min-width: 0; font-size: 12px; line-height: 16px; }
/* Each line reaches into the chip's end padding, where it fades out: a name that fits ends before the fade, a longer one dissolves into the edge. */
.dt-voice-attachment-name > * {
  margin-inline-end: calc(-1 * var(--fade)); padding-inline-end: var(--fade); overflow: hidden; white-space: nowrap;
  mask-image: linear-gradient(to right, #000 calc(100% - var(--fade)), transparent);
}
.dt-voice-attachment-name strong { color: var(--rt-text); font-weight: 500; }
.dt-voice-attachment-name span { color: var(--rt-text-faint); }
${HOVER_CAPABLE} {
  .dt-voice-card-tools { opacity: 0; transition: opacity 120ms var(--rt-ease); }
  .dt-voice-card:is(:hover, :focus-within) .dt-voice-card-tools { opacity: 1; }
  .dt-voice-copy[data-variant="primary"]:hover { background: color-mix(in srgb, var(--rt-primary) 88%, var(--rt-bg)); }
}
`;
