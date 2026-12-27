import { HOVER_CAPABLE } from "../../styles/tokens";

// A linked stack fans out flat, each chip lifted off the one below, so each reads as its own link.
// The lift stops at three steps, inside the gap above the card.
function stackFanned(list: string): string {
  return `${list} > li { rotate: none; }
${list} > li:has(+ li) { translate: 0 -4px; }
${list} > li:has(+ li + li) { translate: 0 -8px; }
${list} > li:has(+ li + li + li) { translate: 0 -12px; }`;
}

const CONVERSATION_SLOTS = 8;

const CONVERSATION_ORDER = [
  ...Array.from(
    { length: CONVERSATION_SLOTS },
    (_, index) =>
      `.dt-voice-list > li:nth-last-child(${index + 1}) { --cascade-slot: ${index + 1}; }`
  ),
  `.dt-voice-list > li:nth-last-child(n + ${CONVERSATION_SLOTS + 1}) { --cascade-slot: ${CONVERSATION_SLOTS + 1}; }`,
].join("\n");

// What was said keeps one type from the live caption to its passage bubble, so the text never resizes as it lands.
export const SAID_TYPE =
  "font-size: 14px; font-weight: 450; line-height: 21px;";

export const FEEDBACK_STYLES = `
.dt-voice-list { display: flex; flex-direction: column; gap: 14px; margin: 0; padding: 0; list-style: none; }
.dt-panel .dt-voice-list > [data-flip="to"] { transition: none; }
/* A conversation enters item by item rather than as one block. It opens at its end, so the newest leads and older ones follow upward. */
.dt-surface[data-state="panel"] .dt-panel .dt-body > .dt-voice:has(> .dt-voice-session) { animation: none; }
.dt-surface[data-state="panel"] :is(.dt-voice > .dt-voice-copy, .dt-voice-params, .dt-voice-list > li) {
  animation: dt-cascade var(--cascade-span) var(--rt-ease) backwards;
  animation-delay: calc(var(--cascade-wait) + var(--cascade-slot, 0) * var(--cascade-step) * 2);
}
${CONVERSATION_ORDER}
/* An item added later arrives on its own; a card that lands from a draft or from the caption has its own entrance.
   The cascade stays listed at no length, so it does not replay once the arrival settles. */
.dt-surface[data-state="panel"] .dt-voice-list > [data-arriving] { animation-duration: 0s; }
.dt-surface[data-state="panel"] .dt-voice-list > [data-arriving]:not(:has([data-landing])) { animation: dt-cascade 0s, dt-arrive 220ms var(--rt-ease) backwards; }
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
/* The title says what to change; the detail under it reads a step back. */
.dt-voice-card[data-kind="feedback"] .dt-voice-bubble > p { color: var(--rt-text-muted); }
.dt-voice-card > footer { display: flex; flex-wrap: wrap; align-items: center; gap: 0 6px; min-height: var(--hit); margin: -6px 0 -4px; padding-inline: 8px 0; }
.dt-voice-card[data-kind="passage"] > footer { flex-direction: row-reverse; padding-inline: 0 8px; }
.dt-voice-card-tools { display: flex; align-items: center; gap: 2px; }
.dt-voice-copy { height: var(--hit); padding: 0 10px 0 8px; font-size: 12px; }
.dt-voice-copy svg { width: 14px; height: 14px; }
.dt-voice-copy[data-variant="icon"] { width: var(--hit); padding: 0; }
.dt-voice-copy:is([data-variant="primary"], [data-variant="floating"]) { background: var(--rt-tab); box-shadow: var(--rt-tab-raise); color: var(--rt-text); }
.dt-voice-copy:is([data-variant="primary"], [data-variant="floating"]) svg { color: currentColor; }
/* A pill raised over the conversation, in the material of the panel's selected tab. */
.dt-voice-copy[data-variant="floating"] { padding: 0 14px 0 12px; font-size: 13px; }
.dt-voice-copy > [data-failed="true"] svg { color: var(--rt-error-ink); }
.dt-voice-copy:is([aria-busy="true"], [aria-disabled="true"]) { opacity: .6; }
.dt-voice-meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; min-width: 0; margin: 0; color: var(--rt-text-faint); font-size: 12px; }
.dt-voice-meta time { font-variant-numeric: tabular-nums; }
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
.dt-voice-attachments > li { display: flex; max-width: 100%; rotate: 1deg; transition: rotate 200ms var(--rt-ease), translate 200ms var(--rt-ease); }
.dt-voice-attachments > li:nth-child(even) { rotate: -1deg; }
.dt-voice-attachments > li:last-child { rotate: none; }
/* The overlap and the tilt together stay inside a chip's padding, so no chip covers the text of the one under it. */
.dt-voice-attachments > li + li { margin-top: -2px; }
${stackFanned(".dt-voice-attachments:has(:focus-visible)")}
@media (prefers-reduced-motion: reduce) {
  .dt-voice-attachments > li { transition: none; }
}
.dt-voice-attachment {
  --fade: 16px;
  position: relative; display: flex; align-items: center; gap: 8px; min-width: 168px; max-width: 264px;
  padding: 6px var(--fade) 6px 6px; border-radius: 14px; background: var(--rt-card); box-shadow: var(--rt-card-ring); color: inherit; text-align: start; text-decoration: none;
}
.dt-voice-thumb { position: relative; flex: none; width: 32px; height: 32px; overflow: hidden; border-radius: 8px; background: var(--rt-bg-hover); }
.dt-voice-thumb::after { content: ""; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 1px var(--rt-border); }
.dt-voice-thumb :is(img, svg) { position: absolute; max-width: none; height: auto; overflow: visible; user-select: none; }
.dt-voice-thumb-mark { fill: none; stroke: var(--rt-accent); stroke-width: 1.5px; vector-effect: non-scaling-stroke; }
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
  ${stackFanned(".dt-voice-attachments:has(a, button):hover")}
  /* The chip under the pointer lights up and its line brightens: a click opens the call site or the screenshot. */
  :is(a, button).dt-voice-attachment:hover { background: linear-gradient(var(--rt-bg-hover), var(--rt-bg-hover)) var(--rt-card); }
  :is(a, button).dt-voice-attachment:hover .dt-voice-attachment-name span { color: var(--rt-text-muted); }
  .dt-voice-copy:is([data-variant="primary"], [data-variant="floating"]):hover { background: linear-gradient(var(--rt-bg-hover), var(--rt-bg-hover)), var(--rt-tab); }
}
.dt-voice-copy[data-variant="floating"]:active { background: linear-gradient(var(--rt-bg-pressed), var(--rt-bg-pressed)), var(--rt-tab); }
`;
