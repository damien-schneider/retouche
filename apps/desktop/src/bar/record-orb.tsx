import { OrbBall } from "../../../../packages/retouche/src/client/voice/view/composer/orb/orb-ball";
import { ORB_STYLES } from "../../../../packages/retouche/src/client/voice/view/composer/orb/orb-styles";
import { themeTokens } from "../../../../packages/retouche/src/theme";
import { commands, type RecorderState } from "../app/contract.gen";
import { OrbMicIcon } from "../ui/icons";

/** What a press does. While it starts, the second one of a double click must do nothing. */
const PRESSES = {
  idle: { act: commands.record, name: "Start recording" },
  preparing: { act: null, name: "Starting" },
  recording: { act: commands.stop, name: "Stop recording" },
  stopping: { act: null, name: "Stopping" },
};

/** The orb of the web version, which turns into its stop square. Its middle is on the edge of the glass. */
export function RecordOrb({
  isDisabled,
  state,
}: {
  isDisabled: boolean;
  state: RecorderState["kind"];
}) {
  const { act, name } = PRESSES[state];
  return (
    <span className="web-look -mt-7 self-start justify-self-center has-aria-disabled:pointer-events-none">
      <style href="retouche-orb" precedence="default">
        {themeTokens(".web-look") + ORB_STYLES}
      </style>
      <button
        aria-disabled={act === null}
        aria-label={name}
        className={
          state === "recording"
            ? "dt-voice-orb dt-voice-live-stop"
            : "dt-voice-orb"
        }
        disabled={isDisabled}
        onClick={() => {
          void act?.();
        }}
        title={name}
        type="button"
      >
        <OrbBall />
        <OrbMicIcon />
        <span aria-hidden className="dt-voice-orb-stop" />
      </button>
    </span>
  );
}
