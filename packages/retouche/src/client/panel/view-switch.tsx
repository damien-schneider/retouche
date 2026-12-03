import { TabGlide } from "../tabs/tab-glide";
import type { LayerNavigation } from "../use-layer-navigation";
import type { Voice } from "../voice/voice";
import { VoiceToggle } from "../voice/voice-toggle";

export const REVIEW_NAME = "Review";

export function ViewSwitch({
  navigation,
  voice,
}: {
  navigation: LayerNavigation;
  voice: Voice;
}) {
  if (!voice.isOffered) {
    return null;
  }
  return (
    <>
      <TabGlide />
      <button
        aria-pressed={!navigation.isVoice}
        className="dt-tab"
        onClick={navigation.showOverrides}
        type="button"
      >
        {REVIEW_NAME}
      </button>
      <VoiceToggle
        isPlaceShown={navigation.isVoice}
        onOpen={navigation.openVoice}
        place="panel"
        voice={voice}
      />
    </>
  );
}
