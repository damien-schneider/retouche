import { EDIT_STYLES } from "./edits/edit-styles";
import { FOLLOW_STYLES } from "./follow/follow-styles";
import { RUN_STYLES } from "./view/run/run-styles";
import { SENT_STYLES } from "./view/sent/sent-styles";
import { MODEL_STYLES } from "./view/settings/agent/model/model-styles";
import { NUMBER_FIELD_STYLES } from "./view/settings/number-field-styles";

/** What writing and following feedback adds to `RECORDER_STYLES`. */
export const FEEDBACK_RUN_STYLES = `
${MODEL_STYLES}
${NUMBER_FIELD_STYLES}
${RUN_STYLES}
${FOLLOW_STYLES}
${EDIT_STYLES}
${SENT_STYLES}
`;
