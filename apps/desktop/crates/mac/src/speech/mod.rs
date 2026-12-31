mod bridge;
mod listener;
#[cfg(test)]
mod tests;

use futures_util::FutureExt;
use futures_util::future::BoxFuture;
use retouche_core::speech::{LanguageNotInstalled, Listener, SpeechLanguage, SystemSpeech};
use tokio::sync::watch;

use bridge::Languages;
use listener::AppleListener;

/// The transcriber built into macOS. It hears one language, and drops what is said in another.
/// The audio stays on this Mac.
#[derive(Clone, Copy, Debug, Default)]
pub struct AppleSpeech;

impl SystemSpeech for AppleSpeech {
    fn languages(&self) -> BoxFuture<'_, Vec<SpeechLanguage>> {
        bridge::languages(Languages::Supported).boxed()
    }

    fn preferred(&self, last_picked: Option<String>) -> BoxFuture<'_, Option<SpeechLanguage>> {
        bridge::preferred(last_picked).boxed()
    }

    fn listener(
        &self,
        language: SpeechLanguage,
        downloaded: watch::Sender<Option<f64>>,
    ) -> BoxFuture<'_, Result<Box<dyn Listener>, LanguageNotInstalled>> {
        async move {
            install(&language.id, &downloaded).await?;
            Ok(Box::new(AppleListener::new(language.id)) as Box<dyn Listener>)
        }
        .boxed()
    }
}

/// Downloads what macOS needs to hear the language, the first time only.
async fn install(
    language: &str,
    downloaded: &watch::Sender<Option<f64>>,
) -> Result<(), LanguageNotInstalled> {
    let mut progress = bridge::install(language);
    let mut installed = Ok(());
    while let Some(told) = progress.recv().await {
        match told {
            Ok(fraction) => {
                downloaded.send_replace(Some(fraction));
            }
            Err(failure) => installed = Err(LanguageNotInstalled(failure)),
        }
    }
    downloaded.send_replace(None);
    installed
}
