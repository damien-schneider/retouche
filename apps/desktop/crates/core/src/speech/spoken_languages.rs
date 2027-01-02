/// One Mistral can be told to expect, online.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct SpokenLanguage {
    /// As ISO 639-1 writes it.
    pub code: &'static str,
    pub name: &'static str,
}

/// The ones its live model is measured in, by name. Mistral refuses Gujarati, Hindi and Marathi beside
/// another one, and ends the recording for a code it does not know.
const KNOWN: [SpokenLanguage; 33] = [
    language("ar", "Arabic"),
    language("bn", "Bengali"),
    language("bg", "Bulgarian"),
    language("ca", "Catalan"),
    language("zh", "Chinese"),
    language("cs", "Czech"),
    language("nl", "Dutch"),
    language("en", "English"),
    language("et", "Estonian"),
    language("tl", "Filipino"),
    language("fi", "Finnish"),
    language("fr", "French"),
    language("de", "German"),
    language("el", "Greek"),
    language("id", "Indonesian"),
    language("it", "Italian"),
    language("ja", "Japanese"),
    language("kn", "Kannada"),
    language("ko", "Korean"),
    language("lv", "Latvian"),
    language("mk", "Macedonian"),
    language("ms", "Malay"),
    language("ml", "Malayalam"),
    language("no", "Norwegian"),
    language("fa", "Persian"),
    language("pl", "Polish"),
    language("pt", "Portuguese"),
    language("ro", "Romanian"),
    language("ru", "Russian"),
    language("sk", "Slovak"),
    language("es", "Spanish"),
    language("te", "Telugu"),
    language("tr", "Turkish"),
];

const fn language(code: &'static str, name: &'static str) -> SpokenLanguage {
    SpokenLanguage { code, name }
}

/// The languages a person says they speak. With none, each sentence can be taken for any language.
#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct SpokenLanguages(Vec<SpokenLanguage>);

impl SpokenLanguages {
    /// Mistral takes no more.
    const MOST: usize = 5;

    /// Leaves out the codes it does not know, as from the settings of another version.
    #[must_use]
    pub fn of(codes: &[String]) -> Self {
        let known = KNOWN
            .into_iter()
            .filter(|language| codes.iter().any(|code| code == language.code));
        Self(known.take(Self::MOST).collect())
    }

    #[must_use]
    pub const fn known() -> &'static [SpokenLanguage] {
        &KNOWN
    }

    #[must_use]
    pub fn picked(&self) -> &[SpokenLanguage] {
        &self.0
    }

    #[must_use]
    pub fn codes(&self) -> Vec<&'static str> {
        self.0.iter().map(|language| language.code).collect()
    }

    #[must_use]
    pub fn can_pick(&self, language: SpokenLanguage) -> bool {
        self.0.len() < Self::MOST || self.0.contains(&language)
    }

    /// Adds the language, or takes it away.
    #[must_use]
    pub fn toggled(&self, code: &str) -> Self {
        let mut codes: Vec<String> = self.codes().into_iter().map(str::to_owned).collect();
        let before = codes.len();
        codes.retain(|picked| picked != code);
        if codes.len() == before && before < Self::MOST {
            codes.push(code.to_owned());
        }
        Self::of(&codes)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn speaking(codes: &[&str]) -> SpokenLanguages {
        SpokenLanguages::of(&codes.iter().map(|&code| code.into()).collect::<Vec<_>>())
    }

    #[test]
    fn a_language_is_added_then_taken_away() {
        let both = speaking(&["fr"]).toggled("en");
        assert_eq!(both, speaking(&["en", "fr"]));
        assert_eq!(both.toggled("fr"), speaking(&["en"]));
        assert_eq!(both.toggled("klingon"), both);
    }

    #[test]
    fn a_sixth_language_waits_for_one_to_leave() {
        let five = speaking(&["de", "en", "es", "fr", "it"]);
        assert_eq!(five.toggled("pt"), five);
        assert_eq!(five.toggled("it").toggled("pt").codes().len(), 5);
        let six = speaking(&["de", "en", "es", "fr", "it", "pt"]);
        assert_eq!(six.codes().len(), 5);
    }
}
