import type { RefCallback } from "react";

import { matchesHotkey } from "./picker/aim/keyboard";
import { plainKeys } from "./shell/portal/plain-keys";
import type { LayerState } from "./use-layer-state";

const STEPS = [
  { delta: 1, key: "j" },
  { delta: -1, key: "k" },
];

export function layerKeys(state: LayerState): RefCallback<HTMLElement> {
  return plainKeys((event) => {
    const { navigation, picker, selection } = state;
    const step = STEPS.find(({ key }) => matchesHotkey(event, key));
    const isEscape = event.key === "Escape";
    if (isEscape && picker.isActive) {
      picker.escape();
    } else if (!navigation.isOpen) {
      return false;
    } else if (
      isEscape &&
      (selection || navigation.element || navigation.isVoice)
    ) {
      navigation.back();
    } else if (isEscape) {
      navigation.close();
    } else if (step === undefined || navigation.isVoice) {
      return false;
    } else {
      state.stepBy(step.delta);
    }
    return true;
  });
}
