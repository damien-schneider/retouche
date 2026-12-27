import { HOVER_CAPABLE } from "../../../styles/tokens";

export const LIVE_NOTES_STYLES = `
.dt-live-tray .dt-live-upload { flex-wrap: nowrap; justify-content: flex-start; padding-block: 2px; font-size: inherit; }
.dt-live-tray .dt-live-upload[data-state="failed"] > span { min-width: 0; }
.dt-live-facts-toggle { width: 100%; padding-inline-end: 12px; text-align: start; }
.dt-live-facts-toggle > span { margin-inline-start: auto; color: var(--rt-text-muted); font-size: 12px; }
.dt-live-facts-toggle > svg { flex: none; width: 14px; height: 14px; color: var(--rt-text-faint); transition: rotate 160ms var(--rt-ease); }
.dt-live-facts-toggle[aria-expanded="true"] > svg { rotate: 180deg; }
.dt-live-facts-toggle:focus-visible { outline-offset: -2px; }
.dt-live-facts {
  display: flex; flex: 1 1 auto; flex-direction: column; gap: 12px; min-height: 0; max-height: 280px; padding: 2px 8px 10px;
  overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin;
}
.dt-live-facts > .dt-hint { margin: 0; padding: 0 4px; }
.dt-live-facts > .dt-diff { flex: none; }
.dt-live-code { display: flex; flex: 0 1 auto; flex-direction: column; min-width: 0; min-height: 0; border-top: var(--hairline) solid var(--rt-border); overflow: clip; }
.dt-live-code[hidden] { display: none; }
.dt-element-code .dt-live-code .dt-code { max-height: 280px; }
.dt-live-code-note { flex: none; margin: 0; padding: 10px 12px; color: var(--rt-text-muted); font-size: 12px; line-height: 16px; text-wrap: pretty; }
/* iOS zooms the page into a field whose text is smaller than this. */
@media (pointer: coarse) {
  .dt-note-field { font-size: 16px; line-height: 22px; }
  .dt-note .icon-btn, .dt-live-tray .dt-btn { min-width: 44px; height: 44px; }
}
${HOVER_CAPABLE} {
  .dt-live-facts-toggle:hover > span { color: var(--rt-text); }
}
`;
