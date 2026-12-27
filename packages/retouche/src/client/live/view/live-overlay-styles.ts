import { CONTENT_STYLES } from "../../styles/content-styles";
import { DOTS_STYLES } from "../../styles/dots-styles";
import { MEASURED_STYLES, SOURCE_STYLES } from "../../styles/inspector-styles";
import { NOTES_STYLES } from "../../styles/notes-styles";
import { PANEL_STYLES } from "../../styles/panel-styles";
import { PICKER_STYLES } from "../../styles/picker-styles";
import { SURFACE_STYLES } from "../../styles/surface-styles";
import { REDUCED_MOTION_STYLES, TOKEN_STYLES } from "../../styles/tokens";
import { RECORDER_STYLES } from "../../voice/recorder-styles";
import { LIVE_NOTES_STYLES } from "./notes/live-notes-styles";
import { LIVE_PANEL_STYLES } from "./panel/panel-styles";

export const LIVE_OVERLAY_STYLES = [
  TOKEN_STYLES,
  SURFACE_STYLES,
  PANEL_STYLES,
  CONTENT_STYLES,
  DOTS_STYLES,
  PICKER_STYLES,
  NOTES_STYLES,
  MEASURED_STYLES,
  SOURCE_STYLES,
  RECORDER_STYLES,
  LIVE_PANEL_STYLES,
  LIVE_NOTES_STYLES,
  REDUCED_MOTION_STYLES,
].join("\n");
