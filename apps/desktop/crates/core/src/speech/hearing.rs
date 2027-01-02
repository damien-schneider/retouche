use serde::Serialize;
use specta::Type;

use super::voxtral::LocalVoxtral;
use super::{SpeechLanguage, SpokenLanguages, SystemSpeech};

const MISTRAL_ID: &str = "mistral";
const MISTRAL_ON_THIS_COMPUTER_ID: &str = "mistral-on-this-mac";

/// Who turns the voice into words. On the page, `kind` is the id of those that hear every language.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Type)]
#[serde(tag = "kind")]
pub enum Hearing {
    #[serde(rename = "system")]
    System(SpeechLanguage),
    #[serde(rename = "mistral")]
    Mistral,
    #[serde(rename = "mistral-on-this-mac")]
    MistralOnThisComputer,
}

/// Who hears a recording, and the languages to expect in it.
#[derive(Clone, Debug)]
pub struct HearingSetup {
    pub hearing: Hearing,
    pub spoken: SpokenLanguages,
}

impl Hearing {
    /// Those that find the language by themselves, and follow a person who mixes two.
    #[must_use]
    pub fn multilingual() -> Vec<Self> {
        let local = LocalVoxtral::downloaded().map(|_| Self::MistralOnThisComputer);
        std::iter::once(Self::Mistral).chain(local).collect()
    }

    /// The one last picked, or the system's own language.
    pub async fn preferred(last_picked: Option<&str>, system: &dyn SystemSpeech) -> Option<Self> {
        let multilingual = Self::multilingual()
            .into_iter()
            .find(|hearing| Some(hearing.id()) == last_picked);
        if multilingual.is_some() {
            return multilingual;
        }
        let language = system.preferred(last_picked.map(str::to_owned)).await?;
        Some(Self::System(language))
    }

    /// Kept from one launch to the next.
    #[must_use]
    pub fn id(&self) -> &str {
        match self {
            Self::System(language) => &language.id,
            Self::Mistral => MISTRAL_ID,
            Self::MistralOnThisComputer => MISTRAL_ON_THIS_COMPUTER_ID,
        }
    }

    /// `None` when it is found while listening.
    #[must_use]
    pub fn language(&self) -> Option<&str> {
        match self {
            Self::System(language) => Some(&language.id),
            Self::Mistral | Self::MistralOnThisComputer => None,
        }
    }
}

#[cfg(test)]
mod tests {
    use futures_util::FutureExt;
    use futures_util::future::BoxFuture;
    use serde_json::json;
    use tokio::sync::watch;

    use super::*;
    use crate::speech::{LanguageNotInstalled, Listener};

    fn french() -> SpeechLanguage {
        SpeechLanguage {
            id: "fr-FR".into(),
            name: "français (France)".into(),
            short_name: "français".into(),
        }
    }

    struct FrenchSystem;

    impl SystemSpeech for FrenchSystem {
        fn languages(&self) -> BoxFuture<'_, Vec<SpeechLanguage>> {
            async { vec![french()] }.boxed()
        }
        fn preferred(&self, _: Option<String>) -> BoxFuture<'_, Option<SpeechLanguage>> {
            async { Some(french()) }.boxed()
        }
        fn listener(
            &self,
            language: SpeechLanguage,
            _: watch::Sender<Option<f64>>,
        ) -> BoxFuture<'_, Result<Box<dyn Listener>, LanguageNotInstalled>> {
            async { Err(LanguageNotInstalled(language.id)) }.boxed()
        }
    }

    #[tokio::test]
    async fn the_one_last_picked_is_found_again_by_its_id() {
        let system = Hearing::System(french());
        for (last_picked, hearing) in [
            (Some("mistral"), Hearing::Mistral),
            (Some("fr-FR"), system.clone()),
            (None, system),
        ] {
            let preferred = Hearing::preferred(last_picked, &FrenchSystem).await;
            assert_eq!(preferred, Some(hearing));
        }
    }

    #[test]
    fn the_page_tells_them_apart_by_their_kind_which_is_their_id() {
        for hearing in [Hearing::Mistral, Hearing::MistralOnThisComputer] {
            let shown = serde_json::to_value(&hearing).unwrap();
            assert_eq!(shown, json!({ "kind": hearing.id() }));
        }
        assert_eq!(
            serde_json::to_value(Hearing::System(french())).unwrap(),
            json!({
                "kind": "system", "id": "fr-FR", "name": "français (France)",
                "shortName": "français",
            })
        );
    }
}
