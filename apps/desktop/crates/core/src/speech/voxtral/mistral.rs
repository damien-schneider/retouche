use std::sync::Arc;
use std::time::Duration;

use reqwest::StatusCode;
use serde::Serialize;
use specta::Type;
use tokio::task::spawn_blocking;

use super::{KeyStore, NotStored, SystemKeyStore, VoxtralServer};
use crate::speech::SpokenLanguages;

const API: &str = "https://api.mistral.ai/v1";
const ANSWER_LIMIT: Duration = Duration::from_secs(10);

/// The key was there when the recording started, and the system or the person kept it from
/// Retouche.
#[derive(Clone, Copy, Debug, Eq, PartialEq, thiserror::Error)]
#[error("the key of Mistral can't be read")]
pub struct MistralKeyUnreadable;

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Type, thiserror::Error)]
#[serde(rename_all = "camelCase")]
pub enum MistralKeyProblem {
    #[error("the key can't be saved")]
    NotSaved,
    #[error("Mistral refused the key")]
    Refused,
    #[error("Mistral can't be reached")]
    Unreachable,
}

/// The person's account at Mistral.
#[derive(Clone, Debug)]
pub struct Mistral {
    api: Arc<str>,
    key: Arc<dyn KeyStore>,
}

impl Default for Mistral {
    fn default() -> Self {
        Self::at(API, SystemKeyStore)
    }
}

impl Mistral {
    pub fn at(api: &str, key: impl KeyStore) -> Self {
        Self {
            api: api.into(),
            key: Arc::new(key),
        }
    }

    #[must_use]
    pub fn has_key(&self) -> bool {
        self.key.is_saved()
    }

    /// Keeps `entered` once Mistral has accepted it.
    pub async fn save_key(&self, entered: &str) -> Result<(), MistralKeyProblem> {
        let key = entered.trim();
        let can_be_one = !key.is_empty() && key.bytes().all(|byte| byte.is_ascii_graphic());
        if !can_be_one {
            return Err(MistralKeyProblem::Refused);
        }
        self.check(key).await?;
        self.keep(key.to_owned()).await
    }

    /// Blocks while the system asks the person.
    pub fn forget_key(&self) -> Result<(), NotStored> {
        self.key.forget()
    }

    /// Where to hear with the saved key.
    pub async fn server(
        &self,
        spoken: &SpokenLanguages,
    ) -> Result<VoxtralServer, MistralKeyUnreadable> {
        let store = Arc::clone(&self.key);
        let key = spawn_blocking(move || store.read())
            .await
            .map_err(|_| MistralKeyUnreadable)?
            .map_err(|error| {
                tracing::warn!(%error, "the key of Mistral can't be read");
                MistralKeyUnreadable
            })?;
        VoxtralServer::mistral(&self.api, &key, spoken).map_err(|_| MistralKeyUnreadable)
    }

    async fn check(&self, key: &str) -> Result<(), MistralKeyProblem> {
        match self.status_with(key).await {
            Ok(StatusCode::OK) => Ok(()),
            Ok(StatusCode::UNAUTHORIZED | StatusCode::FORBIDDEN) => Err(MistralKeyProblem::Refused),
            Ok(_) | Err(_) => Err(MistralKeyProblem::Unreachable),
        }
    }

    async fn status_with(&self, key: &str) -> reqwest::Result<StatusCode> {
        let client = reqwest::Client::builder().timeout(ANSWER_LIMIT).build()?;
        let models = format!("{}/models", self.api);
        let answer = client.get(models).bearer_auth(key).send().await?;
        Ok(answer.status())
    }

    async fn keep(&self, key: String) -> Result<(), MistralKeyProblem> {
        let store = Arc::clone(&self.key);
        spawn_blocking(move || store.save(&key))
            .await
            .map_err(|_| MistralKeyProblem::NotSaved)?
            .map_err(|error| {
                tracing::warn!(%error, "the key of Mistral can't be saved");
                MistralKeyProblem::NotSaved
            })
    }
}
