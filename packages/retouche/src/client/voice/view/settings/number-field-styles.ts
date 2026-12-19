import { HOVER_CAPABLE } from "../../../styles/tokens";

export const NUMBER_FIELD_STYLES = `
.dt-number-field-scrub { display: flex; min-width: 0; cursor: ew-resize; user-select: none; -webkit-user-select: none; }
.dt-number-field-scrub .dt-voice-choice-label { cursor: ew-resize; }
.dt-number-field-cursor { filter: drop-shadow(0 1px 1px rgb(0 0 0 / 0.3)); pointer-events: none; }
.dt-number-field-group {
  display: flex; flex: none; align-items: center; height: 32px; padding: 0 2px;
  border-radius: var(--rt-radius-row); background: var(--rt-bg-hover); color: var(--rt-text);
}
.dt-number-field-group:has(.dt-number-field-input:focus-visible) { outline: auto; outline-offset: 1px; }
.dt-number-field-input {
  width: 3ch; min-width: 0; padding: 0; border: 0; background: none; color: inherit; font: inherit; font-weight: 500;
  font-variant-numeric: tabular-nums; text-align: center; outline: none;
}
.dt-number-field-step {
  display: grid; place-items: center; width: 28px; height: 28px; padding: 0; border: 0; border-radius: var(--rt-radius-xs);
  background: none; color: var(--rt-text-muted); cursor: pointer; transition: background-color 120ms var(--rt-ease), color 120ms var(--rt-ease);
}
.dt-number-field-step svg { width: 14px; height: 14px; }
.dt-number-field-step:disabled { opacity: 0.4; cursor: default; }
.dt-number-field-step:focus-visible { outline-offset: -2px; }
${HOVER_CAPABLE} {
  .dt-number-field-step:not(:disabled):hover { background: var(--rt-bg-pressed); color: var(--rt-text); }
}
`;
