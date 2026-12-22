export const SENT_STYLES = `
.dt-voice-usage {
  display: flex; flex-basis: 100%; flex-wrap: wrap; gap: 2px 10px; margin: 0;
  color: var(--rt-text-faint); font-variant-numeric: tabular-nums;
}
.dt-voice-sent-body {
  display: flex; flex-direction: column; gap: 8px; align-self: stretch;
  color: var(--rt-text-muted); font-size: 12px; transition: opacity 160ms var(--rt-ease);
}
.dt-voice-sent-body:focus { outline: none; }
.dt-voice-sent-body[data-busy="true"] { opacity: .6; }
.dt-voice-sent-counts { display: flex; flex-wrap: wrap; gap: 2px 10px; margin: 0; font-variant-numeric: tabular-nums; }
.dt-voice-sent-shots { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; padding: 0; list-style: none; }
.dt-voice-sent-shots li {
  width: 72px; aspect-ratio: 16 / 10; overflow: hidden;
  border-radius: var(--rt-radius-tiny); background: var(--rt-bg-subtle); box-shadow: var(--rt-card-ring);
}
.dt-voice-sent-shots li > span { display: block; padding: 4px 6px; color: var(--rt-text-faint); font-size: 10px; line-height: 12px; }
.dt-voice-sent-shots img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: top; }
`;
