import "../app/app.css";
import "./transcript.css";
import { commands } from "../app/contract.gen";
import { followRetouche } from "../app/follow-retouche";
import { mount } from "../app/mount";
import { USUAL_WIDTH } from "./history/list-width";
import { trashWithUndo } from "./history/trash-with-undo";
import { followTranscripts } from "./reading/follow-transcripts";
import { Transcript } from "./transcript";
import { followVoice } from "./voice-glow";

const [retouche, listWidth, voice] = await Promise.all([
  followRetouche(),
  commands.listWidth(),
  followVoice(),
]);
document.addEventListener("keydown", closeOnEscape);
const transcripts = followTranscripts(retouche);
mount(
  <Transcript
    bin={trashWithUndo(transcripts)}
    firstListWidth={listWidth ?? USUAL_WIDTH}
    retouche={retouche}
    transcripts={transcripts}
    voice={voice}
  />
);

function closeOnEscape(event: KeyboardEvent): void {
  if (event.key === "Escape") {
    event.preventDefault();
    void commands.toggleTranscript();
  }
}
