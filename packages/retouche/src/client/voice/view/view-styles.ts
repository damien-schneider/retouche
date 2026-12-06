import { HOVER_CAPABLE } from "../../styles/tokens";

export const VIEW_STYLES = `
.dt-voice { display: flex; flex-direction: column; gap: 12px; }
.dt-voice:has(> .dt-voice-session) { flex: 1; }
.dt-voice-session { display: flex; flex: 1; flex-direction: column; gap: 14px; }
.dt-voice-session > .dt-voice-list { margin-top: auto; }
.dt-voice-params { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
.dt-voice-params > * { align-self: stretch; }
.dt-voice-params > .dt-voice-copy { align-self: flex-start; }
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
.dt-voice-rows { display: flex; flex-direction: column; gap: 2px; }
.dt-voice-row {
  display: flex; align-items: center; gap: 10px; width: 100%; min-height: var(--hit); padding: 6px 8px;
  border-radius: var(--rt-radius-row); text-align: start; transition: background-color 120ms var(--rt-ease);
}
.dt-voice-row-text { display: flex; flex: 1; flex-direction: column; gap: 1px; min-width: 0; }
.dt-voice-row-label { font-weight: 500; }
.dt-voice-row-hint { color: var(--rt-text-faint); font-size: 12px; line-height: 16px; text-wrap: pretty; }
.dt-voice-progress { display: block; height: 3px; margin-top: 6px; border-radius: 2px; background: var(--rt-bg-subtle); overflow: hidden; }
.dt-voice-progress > span { display: block; height: 100%; border-radius: inherit; background: var(--rt-accent); transition: width 240ms var(--rt-ease); }
@media (prefers-reduced-motion: reduce) { .dt-voice-progress > span { transition: none; } }
.dt-voice-row > svg { flex: none; width: 16px; height: 16px; color: var(--rt-text); opacity: 0; transition: opacity 120ms var(--rt-ease); }
.dt-voice-row[aria-pressed="true"] > svg { opacity: 1; }
.dt-voice-row:disabled { opacity: 1; cursor: default; }
.dt-voice-row:disabled .dt-voice-row-label { color: var(--rt-text-muted); }
.dt-voice-row-line { display: flex; align-items: center; gap: 4px; }
.dt-voice-row-line > .dt-voice-row { flex: 1; min-width: 0; }
.dt-voice-model-action {
  display: inline-grid; flex: none; place-items: center; min-width: 32px; height: 32px; padding: 0 12px;
  border-radius: var(--rt-pill); color: var(--rt-text-muted); font-size: 12px; font-weight: 500; white-space: nowrap;
  transition: background-color 120ms var(--rt-ease), color 120ms var(--rt-ease);
}
.dt-voice-model-action:has(> svg) { padding: 0; }
.dt-voice-model-action[data-download] { background: var(--rt-bg-subtle); color: var(--rt-accent-ink); }
.dt-voice-model-action[data-armed="true"] { color: var(--rt-error-ink); }
.dt-voice-listening > .dt-voice-choice-label { margin-top: 8px; }
.dt-voice-note code { overflow-wrap: anywhere; }
.dt-voice:has(> .dt-voice-start) { flex: 1; }
.dt-voice-start { flex: 1; }
.dt-voice-empty { display: flex; flex: 1; flex-direction: column; align-items: center; justify-content: center; gap: 18px; padding-block: 16px 40px; }
.dt-voice-keeps { display: flex; flex-direction: column; align-items: center; gap: 12px; text-align: center; }
.dt-voice-keeps ul { display: flex; flex-direction: column; gap: 4px; color: var(--rt-text-muted); margin: 0; padding: 0; list-style: none; }
.dt-voice-keeps li { text-wrap: balance; animation: dt-keep-in 240ms var(--rt-ease) both; }
.dt-voice-keeps li:nth-child(2) { animation-delay: 60ms; }
.dt-voice-keeps li:nth-child(3) { animation-delay: 120ms; }
.dt-voice-kept { display: flex; align-items: center; gap: 4px; margin: 0; color: var(--rt-text-faint); font-size: 12px; animation: dt-keep-in 240ms 180ms var(--rt-ease) both; }
@keyframes dt-keep-in { from { opacity: 0; translate: 0 6px; } }
/* A phone sheet leaves the start screen a short strip, so the picture gives
   way to what a session keeps. */
.dt-body:has(.dt-voice-start) { container: dt-voice-start / size; }
@container dt-voice-start (max-height: 400px) {
  .dt-voice-empty { flex: none; gap: 12px; padding-block: 8px 0; }
  .dt-voice-picture { display: none; }
}
.dt-crumb:has(.dt-voice-day) { display: grid; grid-template-columns: 1fr minmax(0, auto) 1fr; }
.dt-crumb:has(.dt-voice-day) > .dt-crumb-trail { display: contents; }
.dt-crumb:has(.dt-voice-day) .dt-back { grid-column: 1; justify-self: start; }
.dt-crumb:has(.dt-voice-day) > .dt-crumb-tools { grid-column: 3; justify-self: end; }
.dt-title:has(> .dt-voice-day) { grid-column: 2; padding: 0; color: var(--rt-text-muted); font-weight: 500; translate: none; }
.dt-head-tool { position: relative; display: inline-flex; }
.dt-head-tool > [aria-expanded="true"] { background: var(--rt-bg-hover); color: var(--rt-text); }
.dt-head-tool > [data-marked="true"]::after {
  content: ""; position: absolute; top: 7px; right: 7px; width: 6px; height: 6px; border-radius: 50%;
  background: var(--rt-added); box-shadow: 0 0 0 2px var(--rt-bg);
}
.dt-voice-tray.dt-head-tray { width: min(340px, var(--available-width)); max-height: min(70vh, 560px, var(--available-height)); padding: 12px 6px 10px; }
.dt-head-tray > div { display: flex; flex-direction: column; gap: 10px; }
.dt-head-tray-title { margin: 0; color: var(--rt-text); font-size: 13px; font-weight: 600; line-height: 18px; }
.dt-voice-hint { margin: 0; color: var(--rt-text-faint); font-size: 12px; line-height: 16px; text-wrap: pretty; }
.dt-voice-settings { display: flex; flex-direction: column; gap: 14px; }
.dt-voice-choice { display: flex; flex-direction: column; gap: 6px; }
.dt-voice-choice-head { display: inline-flex; flex: none; align-items: center; gap: 2px; min-height: 22px; color: var(--rt-text-muted); }
.dt-voice-choice-label, .dt-voice-field label { flex: none; color: var(--rt-text-muted); }
.dt-voice-field { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.dt-info-button { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; color: var(--rt-text-faint); transition: color 120ms var(--rt-ease); }
.dt-info-button svg { width: 15px; height: 15px; }
.dt-info-tip { max-width: 248px; padding: 7px 10px; border-radius: var(--rt-radius-row); font-weight: 400; line-height: 16px; text-align: start; }
.dt-info-tip code { background: rgb(255 255 255 / 14%); color: inherit; }
.dt-voice-reason { display: flex; gap: 6px; margin: 0; color: var(--rt-text-muted); font-size: 12px; line-height: 16px; text-wrap: pretty; }
.dt-voice-reason svg { flex: none; width: 14px; height: 14px; margin-top: 1px; color: var(--rt-error-ink); }
.dt-voice-select {
  display: flex; align-items: center; gap: 6px; min-width: 0; max-width: 65%; height: 32px; padding: 0 10px 0 12px;
  border-radius: var(--rt-pill); background: var(--rt-bg-subtle); color: var(--rt-text); font-weight: 500;
  transition: background-color 120ms var(--rt-ease);
}
.dt-voice-select[data-popup-open] { background: var(--rt-bg-hover); }
.dt-voice-select:disabled { opacity: 1; color: var(--rt-text-muted); cursor: default; }
.dt-voice-select-value { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.dt-voice-select-icon { display: flex; flex: none; color: var(--rt-text-muted); transition: rotate 160ms var(--rt-ease); }
.dt-voice-select-icon svg { width: 14px; height: 14px; }
.dt-voice-select[data-popup-open] .dt-voice-select-icon { rotate: 180deg; }
.dt-voice-select-popup { min-width: max(var(--anchor-width), 200px); max-width: min(300px, var(--available-width)); }
.dt-voice-select-list {
  max-height: min(320px, var(--available-height)); padding: 4px; overflow-y: auto; overscroll-behavior: contain; scroll-padding-block: 4px; outline: none;
}
.dt-voice-select-item {
  display: flex; align-items: center; gap: 12px; min-height: 32px; padding: 6px 10px 6px 12px;
  border-radius: calc(var(--rt-radius-card) - 4px); outline: none; cursor: pointer; user-select: none; text-wrap: pretty;
}
.dt-voice-select-item[data-highlighted] { background: var(--rt-bg-hover); }
.dt-voice-select-item[data-selected] { font-weight: 500; }
.dt-voice-select-check { display: flex; flex: none; margin-inline-start: auto; color: var(--rt-accent-ink); }
.dt-voice-select-check svg { width: 16px; height: 16px; }
.dt-voice-listening { display: flex; flex-direction: column; gap: 6px; }
.dt-voice-mic { display: flex; flex-direction: column; gap: 6px; }
.dt-voice-mic-level {
  display: flex; align-items: center; justify-content: center; height: 32px; margin: 0;
  border-radius: var(--rt-radius-row); background: var(--rt-bg-subtle); color: var(--rt-text-muted); font-size: 12px;
}
.dt-voice-mic-wave { width: 100%; height: 100%; color: var(--rt-accent); }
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
.dt-voice-segments .dt-tab { flex: 1; justify-content: center; min-width: 0; padding: 0 10px; }
.dt-voice-segments .dt-tab > span { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.dt-voice-analysis { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; color: var(--rt-text-muted); font-size: 12px; }
.dt-voice-analysis > p { display: flex; align-items: center; gap: 6px; margin: 0; }
.dt-voice-analysis svg { width: 14px; height: 14px; }
.dt-voice-analysis[data-state="running"] { min-height: var(--hit); }
.dt-voice-link { display: inline-flex; align-items: center; height: var(--hit); padding: 0 10px; border-radius: var(--rt-pill); color: var(--rt-accent-ink); font-weight: 500; }
.dt-voice-note { margin: 0; color: var(--rt-text-faint); font-size: 12px; }
.dt-voice-shimmer {
  background: linear-gradient(100deg, currentColor 0 38%, var(--rt-text) 50%, currentColor 62% 100%) 0 0 / 250% 100%;
  -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent;
  animation: dt-voice-shimmer 2s cubic-bezier(.4, 0, .6, 1) infinite;
}
@keyframes dt-voice-shimmer { from { background-position: 100% 0; } to { background-position: 0 0; } }
${HOVER_CAPABLE} {
  .dt-voice-row:enabled:hover { background: var(--rt-bg-hover); }
  .dt-voice-model-action:hover { background: var(--rt-bg-hover); color: var(--rt-text); }
  .dt-voice-model-action[data-armed="true"]:hover { color: var(--rt-error-ink); }
  .dt-voice-link:hover { background: var(--rt-bg-hover); }
  .dt-voice-hint :is(a, button):hover { text-decoration: underline; }
  .dt-voice-select:enabled:hover { background: var(--rt-bg-hover); }
  .dt-info-button:hover { color: var(--rt-text-muted); }
}
`;
