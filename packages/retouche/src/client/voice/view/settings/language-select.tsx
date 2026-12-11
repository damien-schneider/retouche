import type { Voice } from "../../voice";
import { type ChoiceOption, SelectField } from "./choice";

export const LANGUAGE_NAME = "Language";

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

export function LanguageSelect({ voice }: { voice: Voice }) {
  const { actions, preferences } = voice;
  return (
    <SelectField
      about={null}
      name={LANGUAGE_NAME}
      onPick={(code) => {
        actions.setPreferences({ language: code });
      }}
      options={languageOptions(preferences.language)}
      value={preferences.language}
    />
  );
}
