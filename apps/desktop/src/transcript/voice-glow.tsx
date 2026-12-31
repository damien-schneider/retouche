import { levelFollower } from "../../../../packages/retouche/src/client/voice/record/voice-level";
import { EdgeGlow } from "../../../../packages/retouche/src/client/voice/view/composer/glow/edge-glow";
import type { LevelFeed } from "../../../../packages/retouche/src/client/voice/view/composer/glow/glow-loop";
import { GLOW_STYLES } from "../../../../packages/retouche/src/client/voice/view/composer/glow/glow-styles";
import { themeTokens } from "../../../../packages/retouche/src/theme";
import { events } from "../app/contract.gen";
import { storeOf } from "../app/store";

/** How loud the voice being recorded is. */
export async function followVoice(): Promise<LevelFeed> {
  const rms = storeOf(0);
  await events.voiceLevel.listen(({ payload }) => {
    rms.set(payload ?? 0);
  });
  const levelFor = levelFollower();
  return {
    read: () => ({ level: levelFor(rms.get()) }),
    subscribe: rms.subscribe,
  };
}

interface VoiceGlowProps {
  isOn: boolean;
  voice: LevelFeed;
}

/**
 * The light of the web version, along the edge of the whole window. It looks for the two `dt-` classes, and
 * follows these corners: `CORNER_RADIUS` in `transcript.rs`.
 */
export function VoiceGlow({ isOn, voice }: VoiceGlowProps) {
  return (
    <div className="web-look dt-stage dt-surface pointer-events-none fixed inset-0 rounded-[26px]">
      <style href="retouche-glow" precedence="default">
        {themeTokens(".web-look") + GLOW_STYLES}
      </style>
      <EdgeGlow feed={voice} isOn={isOn} />
    </div>
  );
}
