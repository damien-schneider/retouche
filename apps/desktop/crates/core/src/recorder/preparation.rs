use tokio::sync::watch;

use super::board::Board;
use super::{RecorderParts, RecorderProblem};
use crate::speech::voxtral::{LocalVoxtral, Mistral, RunningVoxtral, VoxtralListener};
use crate::speech::{
    Hearing, HearingSetup, ListenError, Listener, SpeechLanguage, SpokenLanguages, SystemSpeech,
};

/// A listener ready to hear.
pub(super) struct Prepared {
    pub(super) listener: Box<dyn Listener>,
    /// `None` when it is found while listening.
    pub(super) language: Option<String>,
    /// In memory for as long as it listens.
    pub(super) local_model: Option<RunningVoxtral>,
}

pub(super) fn problem_of(
    error: ListenError,
    local_model: Option<&RunningVoxtral>,
) -> RecorderProblem {
    match error {
        ListenError::KeyRefused | ListenError::Unreachable | ListenError::Stopped(_)
            if local_model.is_some() =>
        {
            tracing::error!(%error, "the local model stopped");
            RecorderProblem::LocalModel
        }
        error => error.into(),
    }
}

pub(super) async fn prepare(
    setup: HearingSetup,
    parts: &RecorderParts,
    board: &Board,
) -> Result<Prepared, RecorderProblem> {
    match setup.hearing {
        Hearing::System(language) => hear_with_system(language, &*parts.system_speech, board).await,
        Hearing::Mistral => hear_with_mistral(&parts.mistral, &setup.spoken).await,
        Hearing::MistralOnThisComputer => hear_with_local_model().await,
    }
}

async fn hear_with_system(
    language: SpeechLanguage,
    system: &dyn SystemSpeech,
    board: &Board,
) -> Result<Prepared, RecorderProblem> {
    let id = language.id.clone();
    let (downloaded, mut download) = watch::channel(None);
    let mut installing = system.listener(language, downloaded);
    let installed = loop {
        tokio::select! {
            biased;
            installed = &mut installing => break installed,
            Ok(()) = download.changed() => board.show_download(*download.borrow_and_update()),
        }
    };
    let listener = installed.map_err(|error| {
        tracing::error!(%error, "the language is missing");
        RecorderProblem::Language
    })?;
    Ok(Prepared {
        listener,
        language: Some(id),
        local_model: None,
    })
}

async fn hear_with_mistral(
    mistral: &Mistral,
    spoken: &SpokenLanguages,
) -> Result<Prepared, RecorderProblem> {
    let server = mistral
        .server(spoken)
        .await
        .map_err(|_| RecorderProblem::MistralKeyUnreadable)?;
    Ok(Prepared {
        listener: Box::new(VoxtralListener::new(server)),
        language: None,
        local_model: None,
    })
}

async fn hear_with_local_model() -> Result<Prepared, RecorderProblem> {
    let model = LocalVoxtral::downloaded().ok_or(RecorderProblem::LocalModel)?;
    let running = model
        .start()
        .await
        .map_err(|_| RecorderProblem::LocalModel)?;
    Ok(Prepared {
        listener: Box::new(VoxtralListener::new(running.server().clone())),
        language: None,
        local_model: Some(running),
    })
}
