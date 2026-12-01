import { Z_INDEX } from "../../styles/tokens";

export const PAGE_STYLES = `
.dt-voice-page { position: fixed; top: 0; left: 0; z-index: ${Z_INDEX.pick}; width: 0; height: 0; contain: layout; pointer-events: none; }
.dt-voice-wave { position: fixed; top: 0; left: 0; z-index: ${Z_INDEX.wave}; width: 100vw; height: 100vh; color: var(--rt-error); pointer-events: none; transition: opacity 200ms var(--rt-ease-exit); }
.dt-voice-wave[data-ending="true"] { opacity: 0; }
`;
