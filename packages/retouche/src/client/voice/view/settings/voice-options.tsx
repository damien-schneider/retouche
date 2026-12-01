import { VOICE_MAX_IMAGES } from "../../../../protocol";
import { PHASE_TRAITS, type Voice } from "../../voice";
import { PROBLEM_CHOICES } from "../voice-problem";
import { AgentChoice } from "./agent/agent-choice";
import { Choice, type ChoiceOption, SelectField } from "./choice";
import { ListeningOptions } from "./hearing-choice";

export const LANGUAGE_NAME = "Language";
export const FEEDBACK_GROUP_NAME = "Feedback";
export const LIVE_NAME = "While I talk";
export const AT_STOP_NAME = "When I stop";
export const SCREENSHOTS_NAME = "Screenshots per run";

const SCREENSHOT_COUNTS: ChoiceOption<string>[] = Array.from(
  { length: VOICE_MAX_IMAGES + 1 },
  (_, count) => ({
    label: count === 0 ? "None" : `Up to ${count}`,
    value: String(count),
  })
);

const LANGUAGES = [
  "en-US",
  "en-GB",
  "fr-FR",
  "de-DE",
  "es-ES",
  "it-IT",
  "pt-BR",
  "nl-NL",
  "pl-PL",
  "sv-SE",
  "ja-JP",
  "ko-KR",
  "zh-CN",
  "hi-IN",
];

const TIMINGS: ChoiceOption<boolean>[] = [
  { label: LIVE_NAME, value: true },
  { label: AT_STOP_NAME, value: false },
];

function languageName(names: Intl.DisplayNames, code: string): string {
  try {
    return names.of(code) ?? code;
  } catch {
    return code;
  }
}

function languageOptions(current: string): ChoiceOption<string>[] {
  const names = new Intl.DisplayNames([navigator.language], {
    type: "language",
  });
  const codes = new Set([current, ...navigator.languages, ...LANGUAGES]);
  return [...codes].map((code) => ({
    label: languageName(names, code),
    value: code,
  }));
}

function LanguageSelect({ voice }: { voice: Voice }) {
  const { language } = voice.preferences;
  return (
    <SelectField
      about={null}
      name={LANGUAGE_NAME}
      onPick={(code) => {
        voice.actions.setPreferences({ language: code });
      }}
      options={languageOptions(language)}
      value={language}
    />
  );
}

function ScreenshotsSelect({ voice }: { voice: Voice }) {
  return (
    <SelectField
      about="Each analysis run attaches up to this many screenshots of the elements you talked about. Fewer screenshots cost fewer tokens."
      name={SCREENSHOTS_NAME}
      onPick={(count) => {
        voice.actions.setPreferences({ images: Number(count) });
      }}
      options={SCREENSHOT_COUNTS}
      value={String(voice.preferences.images)}
    />
  );
}

export function ProblemChoice({ voice }: { voice: Voice }) {
  const { problem } = voice;
  const choice = problem === null ? undefined : PROBLEM_CHOICES[problem];
  if (choice === "language") {
    return <LanguageSelect voice={voice} />;
  }
  if (choice === "hearing") {
    return <ListeningOptions voice={voice} />;
  }
  return null;
}

export function VoiceOptions({ voice }: { voice: Voice }) {
  const { actions, agents, phase, preferences } = voice;
  const isWritten = agents !== null && agents.length > 0;
  return (
    <div className="dt-voice-settings">
      {PHASE_TRAITS[phase].isUnderway && agents !== null && (
        <AgentChoice agents={agents} voice={voice} />
      )}
      <LanguageSelect voice={voice} />
      {isWritten && (
        <Choice
          about={null}
          name={FEEDBACK_GROUP_NAME}
          onPick={(isLive) => {
            actions.setPreferences({ isLive });
          }}
          options={TIMINGS}
          value={preferences.isLive}
        />
      )}
      {isWritten && <ScreenshotsSelect voice={voice} />}
    </div>
  );
}
