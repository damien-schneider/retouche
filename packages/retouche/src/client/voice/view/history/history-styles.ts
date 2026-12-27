import { HOVER_CAPABLE } from "../../../styles/tokens";

export const HISTORY_STYLES = `
.dt-voice-history { display: flex; flex-direction: column; gap: 6px; outline: none; }
.dt-voice-history > .dt-voice-note, .dt-voice-history > .dt-voice-reason { padding: 0 4px; }
.dt-voice-past-list { display: flex; flex-direction: column; gap: 2px; margin: 0; padding: 0; list-style: none; }
.dt-voice-past {
  display: flex; flex-wrap: wrap; align-items: center; gap: 2px; padding-right: 2px;
  border-radius: var(--rt-radius-row); transition: background-color 120ms var(--rt-ease);
}
.dt-voice-past[aria-current="true"] { background: var(--rt-bg-subtle); }
.dt-voice-past-main {
  display: flex; flex: 1; align-items: baseline; gap: 12px; min-width: 0; padding: 7px 8px;
  border-radius: var(--rt-radius-row); text-align: start;
}
.dt-voice-past-label, .dt-voice-past-facts { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.dt-voice-past-label { flex: 1 1 auto; }
.dt-voice-past-facts { flex: none; max-width: 60%; color: var(--rt-text-faint); font-size: 12px; font-variant-numeric: tabular-nums; }
.dt-voice-past-delete { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.dt-voice-past-delete svg { width: 14px; height: 14px; }
.dt-voice-past-delete[data-asking="true"] { order: 1; width: 100%; padding: 0 8px 6px; }
.dt-voice-past-delete [data-variant="danger"] { color: var(--rt-error-ink); }
.dt-voice-past :is(.dt-btn, .dt-voice-past-main)[aria-busy="true"] { opacity: .6; }
/* The run line stays one line: the agent's name gives way first, the time and the count never wrap. */
.dt-info-text > .dt-voice-run-facts { flex-wrap: nowrap; }
.dt-info-text > .dt-voice-run-facts > span:first-child { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.dt-info-text > .dt-voice-run-facts > :not(:first-child) { flex: none; white-space: nowrap; }
.dt-voice-run-details { display: flex; flex-direction: column; gap: 2px; }
${HOVER_CAPABLE} {
  .dt-voice-analysis .dt-info-text:hover { color: var(--rt-text); }
  .dt-voice-past:has(> button.dt-voice-past-main:hover) { background: var(--rt-bg-hover); }
  .dt-voice-past-delete:not([data-asking="true"]) { opacity: 0; transition: opacity 100ms var(--rt-ease-exit); }
  .dt-voice-past:is(:hover, :focus-within) .dt-voice-past-delete { opacity: 1; transition: opacity 120ms var(--rt-ease); }
}
`;
