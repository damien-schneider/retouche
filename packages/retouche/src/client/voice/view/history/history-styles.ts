import { HOVER_CAPABLE } from "../../../styles/tokens";

export const HISTORY_STYLES = `
.dt-voice-history-head { display: flex; align-items: center; gap: 8px; min-height: var(--hit); padding-inline-start: 4px; }
.dt-voice-when { display: flex; flex: 1; align-items: baseline; gap: 6px; min-width: 0; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
.dt-voice-when > :first-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.dt-voice-when > span { color: var(--rt-text-muted); font-weight: 400; }
.dt-voice-more { flex: none; }
.dt-voice-more svg { width: 14px; height: 14px; color: var(--rt-error); }
.dt-voice-history-toggle { flex: none; gap: 4px; color: var(--rt-text-muted); }
.dt-voice-history-toggle > svg { width: 14px; height: 14px; transition: rotate 160ms var(--rt-ease); }
.dt-voice-history-toggle[data-alone="true"][aria-expanded="true"] > svg { rotate: 180deg; }
.dt-voice-history-toggle.icon-btn > svg { width: 16px; height: 16px; }
.dt-voice-history-toggle.icon-btn[aria-expanded="true"] { background: var(--rt-bg-hover); color: var(--rt-text); }
.dt-voice-history-toggle[data-alone="true"] { flex: 1; gap: 6px; margin-inline: -6px; border-radius: var(--rt-radius-row); color: var(--rt-text); font-weight: 600; }
.dt-voice-history-toggle[data-alone="true"] > svg { margin-inline-start: auto; color: var(--rt-text-muted); }
.dt-voice-new {
  display: flex; align-items: center; gap: 8px; min-height: var(--hit); padding: 6px 8px;
  border-radius: var(--rt-radius-row); font-weight: 500; text-align: start; transition: background-color 120ms var(--rt-ease);
}
.dt-voice-new svg { width: 16px; height: 16px; color: var(--rt-text-muted); }
.dt-voice-history-body { display: flex; flex-direction: column; gap: 6px; margin-top: 2px; }
.dt-voice-history-body > .dt-voice-note { padding: 0 4px; }
.dt-voice-history-body > .dt-voice-reason { align-items: center; padding: 0 4px; }
.dt-voice-past-list {
  display: flex; flex-direction: column; gap: 2px; max-height: min(50vh, 360px); margin: 0; padding: 0;
  overflow-y: auto; overscroll-behavior: contain; list-style: none;
}
.dt-voice-past { display: flex; flex-wrap: wrap; align-items: center; gap: 2px; border-radius: var(--rt-radius-row); }
.dt-voice-past[aria-current="true"] { background: var(--rt-bg-subtle); }
.dt-voice-past-main {
  display: flex; flex: 1; flex-direction: column; gap: 2px; min-width: 0; padding: 6px 8px;
  border-radius: var(--rt-radius-row); text-align: start; transition: background-color 120ms var(--rt-ease);
}
.dt-voice-past-label, .dt-voice-past-facts { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.dt-voice-past-facts { color: var(--rt-text-faint); font-size: 12px; font-variant-numeric: tabular-nums; }
.dt-voice-past-delete { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.dt-voice-past-delete svg { width: 14px; height: 14px; }
.dt-voice-past-delete[data-asking="true"] { width: 100%; padding: 0 8px 6px; }
.dt-voice-past-delete [data-variant="danger"] { color: var(--rt-error-ink); }
.dt-voice-past-delete [aria-busy="true"] { opacity: .6; }
.dt-voice-rerun { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; }
.dt-voice-rerun > span { margin-inline-end: 2px; color: var(--rt-text-muted); font-size: 12px; }
.dt-voice-link.dt-voice-run-toggle { max-width: calc(100% + 12px); margin-inline-start: -6px; color: var(--rt-text-muted); font-weight: 400; text-align: start; }
.dt-voice-run-details { display: flex; flex-direction: column; gap: 10px; padding-inline-start: 4px; }
.dt-voice-feedback { display: flex; flex-direction: column; gap: 8px; }
.dt-voice-feedback-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: var(--hit); padding-inline-start: 4px; }
.dt-voice-feedback-head h3 { display: flex; align-items: center; gap: 6px; margin: 0; font-size: inherit; font-weight: 600; }
.dt-voice-feedback-head > .dt-voice-copy { background: var(--rt-primary); box-shadow: 0 1px 2px rgb(0 0 0 / 12%); color: var(--rt-primary-text); }
.dt-voice-feedback-head > .dt-voice-copy svg { color: currentColor; }
${HOVER_CAPABLE} {
  .dt-voice-history-toggle:hover { color: var(--rt-text); }
  .dt-voice-new:hover { background: var(--rt-bg-hover); }
  button.dt-voice-past-main:hover { background: var(--rt-bg-hover); }
  .dt-voice-feedback-head > .dt-voice-copy:hover { background: color-mix(in srgb, var(--rt-primary) 88%, var(--rt-bg)); }
}
@media (prefers-reduced-motion: reduce) {
  .dt-voice-history-toggle > svg { transition: none; }
}
`;
