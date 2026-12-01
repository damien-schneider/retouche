import { HOVER_CAPABLE } from "../../styles/tokens";

export const VIEW_STYLES = `
.dt-voice { display: flex; flex-direction: column; gap: 12px; }
.dt-voice-fold {
  display: flex; flex-direction: column; align-items: flex-start; gap: 6px; transition: height 140ms var(--rt-ease-exit);
}
.dt-voice-fold[data-open="true"] { transition: height 220ms var(--rt-ease); }
.dt-voice-fold > * { flex-shrink: 0; }
.dt-voice-fold-toggle { gap: 4px; margin-inline-start: -10px; color: var(--rt-text-muted); font-size: 12px; }
.dt-voice-fold-toggle svg { width: 14px; height: 14px; transition: rotate 160ms var(--rt-ease); }
.dt-voice-fold-toggle[aria-expanded="true"] svg { rotate: 180deg; }
.dt-voice-fold-body { align-self: stretch; padding-top: 4px; }
.dt-voice-agent-pending { display: flex; align-items: center; min-height: 32px; }
.dt-voice-adapter { display: flex; flex-direction: column; gap: 2px; }
.dt-voice-install { display: flex; align-items: center; gap: 2px; min-width: 0; }
.dt-voice-catalog { display: flex; flex-direction: column; gap: 10px; }
.dt-voice-catalog ul { display: flex; flex-direction: column; gap: 12px; margin: 0; padding: 0; list-style: none; }
.dt-voice-catalog li { display: flex; flex-direction: column; gap: 2px; text-wrap: pretty; }
.dt-voice-catalog-name { font-weight: 500; }
.dt-voice-problem {
  display: flex; flex-direction: column; gap: 8px; padding: 10px 12px;
  border-radius: var(--rt-radius-card); background: color-mix(in srgb, var(--rt-error) 8%, transparent); text-wrap: pretty;
}
.dt-voice-problem[data-blocker="true"] { background: var(--rt-bg-subtle); color: var(--rt-text-muted); }
.dt-voice-problem > p { display: flex; gap: 8px; margin: 0; }
.dt-voice-problem > p > svg { margin-top: 2px; color: var(--rt-error-ink); }
.dt-voice-remedy { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.dt-voice-remedy svg { width: 14px; height: 14px; }
.dt-voice-start { display: flex; flex-direction: column; gap: 14px; padding: 6px 2px 4px; }
.dt-voice-start-hero { display: flex; flex-direction: column; gap: 4px; padding: 4px 2px 2px; }
.dt-voice-start-hero h3 { margin: 0; font-size: 15px; font-weight: 600; line-height: 20px; }
.dt-voice-start-hero p { margin: 0; color: var(--rt-text-muted); text-wrap: pretty; }
.dt-voice-continue {
  display: flex; align-items: center; gap: 8px; min-height: var(--hit); padding: 8px 10px 8px 14px; border-radius: var(--rt-radius-card);
  background: var(--rt-bg-subtle); text-align: start; transition: background-color 120ms var(--rt-ease);
}
.dt-voice-continue-name { font-weight: 500; }
.dt-voice-continue-meta { flex: 1; min-width: 0; overflow: hidden; color: var(--rt-text-faint); font-variant-numeric: tabular-nums; white-space: nowrap; text-overflow: ellipsis; }
.dt-voice-continue > svg { flex: none; width: 16px; height: 16px; color: var(--rt-text-muted); }
.dt-voice-rows { display: flex; flex-direction: column; gap: 2px; }
.dt-voice-row {
  display: flex; align-items: center; gap: 10px; width: 100%; min-height: var(--hit); padding: 6px 8px;
  border-radius: var(--rt-radius-row); text-align: start; transition: background-color 120ms var(--rt-ease);
}
.dt-voice-row-text { display: flex; flex: 1; flex-direction: column; gap: 1px; min-width: 0; }
.dt-voice-row-label { font-weight: 500; }
.dt-voice-row-hint { color: var(--rt-text-faint); font-size: 12px; line-height: 16px; text-wrap: pretty; }
.dt-voice-row > svg { flex: none; width: 16px; height: 16px; color: var(--rt-text); opacity: 0; transition: opacity 120ms var(--rt-ease); }
.dt-voice-row[aria-pressed="true"] > svg { opacity: 1; }
.dt-voice-spot { display: flex; flex-direction: column; gap: 14px; padding-top: 4px; }
.dt-voice-keeps {
  position: relative; padding: 12px 36px 12px 14px;
  border-radius: var(--rt-radius-card); background: var(--rt-card); box-shadow: var(--rt-card-ring);
}
.dt-voice-keeps > .dt-info { position: absolute; top: 8px; right: 8px; }
.dt-voice-keeps ul { display: flex; flex-direction: column; gap: 8px; margin: 0; padding: 0; list-style: none; }
.dt-voice-keeps li { display: flex; gap: 10px; text-wrap: pretty; }
.dt-voice-keeps svg { flex: none; width: 16px; height: 16px; margin-top: 2px; color: var(--rt-text-muted); }
.dt-voice-hint { margin: 0; color: var(--rt-text-faint); font-size: 12px; line-height: 16px; text-wrap: pretty; }
.dt-voice-settings { display: flex; flex-direction: column; gap: 14px; }
.dt-voice-choice { display: flex; flex-direction: column; gap: 6px; }
.dt-voice-choice-head { display: inline-flex; flex: none; align-items: center; gap: 2px; min-height: 22px; color: var(--rt-text-muted); }
.dt-voice-choice-label, .dt-voice-field label { flex: none; color: var(--rt-text-muted); }
.dt-voice-field { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.dt-info { position: relative; display: inline-flex; }
.dt-info-button { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; color: var(--rt-text-faint); transition: color 120ms var(--rt-ease); }
.dt-info-button svg { width: 15px; height: 15px; }
.dt-info-tip {
  position: absolute; z-index: 3; top: calc(100% + 4px); inset-inline-start: -6px; width: max-content; max-width: 248px;
  padding: 7px 10px; border-radius: var(--rt-radius-row); background: var(--rt-tooltip); box-shadow: var(--rt-shadow-popover);
  color: var(--rt-tooltip-text); font-size: 12px; font-weight: 400; line-height: 16px; text-align: start; text-wrap: pretty;
  opacity: 0; translate: 0 -2px; visibility: hidden; pointer-events: none;
  transition: opacity 90ms var(--rt-ease-exit), translate 90ms var(--rt-ease-exit), visibility 0s 90ms;
}
.dt-info-tip::before { content: ""; position: absolute; inset: -6px 0 auto; height: 6px; }
.dt-info-tip code { background: rgb(255 255 255 / 14%); color: inherit; }
.dt-info[data-side="end"] .dt-info-tip { inset-inline: auto -6px; }
.dt-info:not([data-dismissed="true"]):focus-within .dt-info-tip {
  opacity: 1; translate: 0 0; visibility: visible; pointer-events: auto;
  transition: opacity 140ms var(--rt-ease), translate 140ms var(--rt-ease), visibility 0s;
}
.dt-voice-reason { display: flex; gap: 6px; margin: 0; color: var(--rt-text-muted); font-size: 12px; line-height: 16px; text-wrap: pretty; }
.dt-voice-reason svg { flex: none; width: 14px; height: 14px; margin-top: 1px; color: var(--rt-error-ink); }
.dt-voice-select {
  display: grid; align-items: center; min-width: 0; max-width: 65%; border-radius: var(--rt-pill);
  background: var(--rt-bg-subtle); transition: background-color 120ms var(--rt-ease);
}
.dt-voice-select > * { grid-area: 1 / 1; }
.dt-voice-select select {
  appearance: none; min-width: 0; height: 32px; padding: 0 30px 0 12px; border: 0; border-radius: var(--rt-pill);
  overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
  background: transparent; color: var(--rt-text); font: inherit; font-weight: 500;
}
.dt-voice-select svg { justify-self: end; width: 14px; height: 14px; margin-right: 10px; color: var(--rt-text-muted); pointer-events: none; }
@supports (appearance: base-select) {
  .dt-voice-select select, .dt-voice-select ::picker(select) { appearance: base-select; }
  .dt-voice-select select::picker-icon { display: none; }
  .dt-voice-select select { display: flex; align-items: center; padding-inline-end: 40px; mask-image: linear-gradient(to left, transparent 28px, #000 40px); }
  .dt-voice-select select:focus-visible { outline: none; }
  .dt-voice-select:has(select:focus-visible) { outline: 2px solid var(--rt-accent); outline-offset: 2px; }
  .dt-voice-select ::picker(select) {
    position-area: block-end span-inline-start; min-inline-size: max(anchor-size(self-inline), 200px); max-width: min(300px, 90vw); max-height: min(320px, 60vh); margin-block: 4px; padding: 4px; border: 0;
    border-radius: var(--rt-radius-card); background: var(--rt-card); box-shadow: var(--rt-shadow-popover); color: var(--rt-text);
  }
  .dt-voice-select option { gap: 12px; min-height: 32px; padding: 6px 10px 6px 12px; border-radius: calc(var(--rt-radius-card) - 4px); font-weight: 400; text-wrap: pretty; }
  .dt-voice-select option:checked { font-weight: 500; }
  .dt-voice-select option::checkmark { order: 1; margin-inline-start: auto; color: var(--rt-accent-ink); }
  .dt-voice-select option:focus-visible { background: var(--rt-bg-hover); outline: none; }
}
.dt-voice-listening { display: flex; flex-direction: column; gap: 6px; }
.dt-voice-hint :is(a, button) { color: var(--rt-accent-ink); font-weight: 500; text-decoration: none; }
.dt-voice-add-key { align-self: flex-start; margin-inline-start: -10px; }
.dt-voice-key {
  display: flex; flex-direction: column; gap: 10px; padding: 12px 14px;
  border-radius: var(--rt-radius-card); background: var(--rt-card); box-shadow: var(--rt-card-ring);
}
.dt-voice-key-input {
  min-width: 0; width: 65%; height: 32px; padding: 0 12px; border: 0; border-radius: var(--rt-pill);
  background: var(--rt-card); box-shadow: inset 0 0 0 1px var(--rt-border); color: var(--rt-text); font: inherit;
}
.dt-voice-key-input::placeholder { color: var(--rt-text-faint); }
.dt-voice-key-input[aria-invalid="true"] { box-shadow: inset 0 0 0 1px var(--rt-error-ink); }
.dt-voice-key-actions { display: flex; gap: 8px; }
.dt-voice-segments { display: flex; padding: 2px; border-radius: var(--rt-pill); background: var(--rt-bg-subtle); }
.dt-voice-segments button {
  display: flex; flex: 1; align-items: center; justify-content: center; min-width: 0; height: 28px; padding: 0 10px;
  border-radius: var(--rt-pill); color: var(--rt-text-muted); font-weight: 500;
  transition: background-color 120ms var(--rt-ease), color 120ms var(--rt-ease);
}
.dt-voice-segments button > span { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.dt-voice-segments [aria-pressed="true"] { background: var(--rt-card); box-shadow: var(--rt-card-ring); color: var(--rt-text); }
.dt-voice-analysis { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; color: var(--rt-text-muted); font-size: 12px; }
.dt-voice-analysis > p { display: flex; align-items: center; gap: 6px; margin: 0; }
.dt-voice-analysis svg { width: 14px; height: 14px; }
.dt-voice-analysis[data-state="running"] { min-height: var(--hit); }
.dt-voice-link { display: inline-flex; align-items: center; height: var(--hit); padding: 0 10px; border-radius: var(--rt-pill); color: var(--rt-accent-ink); font-weight: 500; }
.dt-voice-note { margin: 0; color: var(--rt-text-faint); font-size: 12px; }
.dt-voice-shimmer {
  background: linear-gradient(90deg, var(--rt-text-muted) 40%, var(--rt-text) 50%, var(--rt-text-muted) 60%) 0 0 / 300% 100%;
  -webkit-background-clip: text; background-clip: text; color: transparent;
  animation: dt-voice-shimmer 1.6s linear infinite;
}
@keyframes dt-voice-shimmer { from { background-position: 100% 0; } to { background-position: 0 0; } }
.dt-voice-transcript summary {
  display: flex; align-items: center; gap: 8px; height: var(--hit); padding: 0 10px; margin-inline: -6px; width: fit-content;
  border-radius: var(--rt-pill); color: var(--rt-text-muted); font-weight: 500; list-style: none;
}
.dt-voice-transcript summary::-webkit-details-marker { display: none; }
.dt-voice-transcript ol { display: flex; flex-direction: column; gap: 6px; margin: 4px 0 0; padding: 0 4px; list-style: none; }
.dt-voice-transcript li { display: grid; grid-template-columns: 36px 1fr; gap: 8px; text-wrap: pretty; }
.dt-voice-transcript time { color: var(--rt-text-faint); font-size: 12px; font-variant-numeric: tabular-nums; }
${HOVER_CAPABLE} {
  .dt-voice-row:hover, .dt-voice-continue:hover { background: var(--rt-bg-hover); }
  .dt-voice-segments button:not([aria-pressed="true"]):hover { color: var(--rt-text); }
  .dt-voice-link:hover { background: var(--rt-bg-hover); }
  .dt-voice-hint :is(a, button):hover { text-decoration: underline; }
  .dt-voice-transcript summary:hover { color: var(--rt-text); }
  .dt-voice-select:has(select:hover) { background: var(--rt-bg-hover); }
  .dt-voice-select option:hover { background: var(--rt-bg-hover); }
  .dt-info-button:hover { color: var(--rt-text-muted); }
  .dt-info:not([data-dismissed="true"]):hover .dt-info-tip {
    opacity: 1; translate: 0 0; visibility: visible; pointer-events: auto;
    transition: opacity 140ms var(--rt-ease), translate 140ms var(--rt-ease), visibility 0s;
  }
}
`;
