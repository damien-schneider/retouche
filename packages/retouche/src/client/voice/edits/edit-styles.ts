export const EDIT_STYLES = `
.dt-voice-edit .dt-voice-run-head { align-items: center; }
.dt-voice-edit-live > [role="status"] { flex: 1; min-width: 0; text-wrap: pretty; }
.dt-voice-edit-ask {
  display: flex; flex-direction: column; gap: 6px; padding: 8px 10px; border-radius: var(--rt-radius-row);
  background: var(--rt-bg-subtle); color: var(--rt-text);
}
.dt-voice-edit-ask > p { margin: 0; overflow-wrap: anywhere; text-wrap: pretty; }
.dt-voice-edit-options { display: flex; flex-wrap: wrap; gap: 4px 8px; }
.dt-voice-edit-adapter { display: flex; flex-direction: column; gap: 6px; }
`;
