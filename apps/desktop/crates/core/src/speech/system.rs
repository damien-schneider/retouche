use futures_util::future::BoxFuture;
use serde::{Deserialize, Serialize};
use specta::Type;
use tokio::sync::watch;

use super::Listener;

/// A language the system's own transcriber hears.
#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct SpeechLanguage {
    /// As BCP 47 writes it.
    pub id: String,
    /// As the person's own language names it, country included.
    pub name: String,
    /// Without the country.
    pub short_name: String,
}

/// The transcriber that comes with the system. One without any hears no language.
pub trait SystemSpeech: Send + Sync + 'static {
    /// By name.
    fn languages(&self) -> BoxFuture<'_, Vec<SpeechLanguage>>;
    /// The one last picked, or the system's own.
    fn preferred(&self, last_picked: Option<String>) -> BoxFuture<'_, Option<SpeechLanguage>>;
    /// Downloads the language when it is missing, telling how far it is from 0 to 1.
    fn listener(
        &self,
        language: SpeechLanguage,
        downloaded: watch::Sender<Option<f64>>,
    ) -> BoxFuture<'_, Result<Box<dyn Listener>, LanguageNotInstalled>>;
}

#[derive(Clone, Debug, Eq, PartialEq, thiserror::Error)]
#[error("the language can't be installed: {0}")]
pub struct LanguageNotInstalled(pub String);
