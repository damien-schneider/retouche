import { useId, useRef, useState } from "react";

import { glideIn } from "../../../motion/height-glide";
import { ChevronDownIcon } from "../../../shell/icons";
import type { Voice } from "../../voice";
import { VoiceOptions } from "../settings/voice-options";

export const SETTINGS_NAME = "Settings";

export function LiveOptions({ voice }: { voice: Voice }) {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const bodyId = useId();
  return (
    <div className="dt-voice-fold" data-open={isOpen} ref={ref}>
      <button
        aria-controls={bodyId}
        aria-expanded={isOpen}
        className="dt-voice-link dt-voice-fold-toggle"
        onClick={() => {
          glideIn(ref, () => {
            setIsOpen(!isOpen);
          });
        }}
        type="button"
      >
        <span>{SETTINGS_NAME}</span>
        <ChevronDownIcon />
      </button>
      {isOpen && (
        <div className="dt-voice-fold-body" id={bodyId}>
          <VoiceOptions place="live" voice={voice} />
        </div>
      )}
    </div>
  );
}
