import { type ChoiceOption, SelectField } from "./choice";

export const LANGUAGE_NAME = "Language";
export const LISTENING_GROUP_NAME = "Listening";
export const BROWSER_NAME = "Browser";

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

export function LanguageSelect({
  language,
  onPick,
}: {
  language: string;
  onPick: (language: string) => void;
}) {
  return (
    <SelectField
      about={null}
      name={LANGUAGE_NAME}
      onPick={onPick}
      options={languageOptions(language)}
      value={language}
    />
  );
}
