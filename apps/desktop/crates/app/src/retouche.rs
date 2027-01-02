use std::path::PathBuf;
use std::sync::Arc;

use retouche_core::recorder::{Recorder, RecorderParts};
use retouche_core::recording::RecordingsFolder;
use retouche_core::speech::voxtral::{Mistral, MistralKeyProblem};
use retouche_core::speech::{Hearing, HearingSetup, SpokenLanguages, SystemSpeech};
use tokio::sync::watch;

use crate::controls::{
    Controls, Failure, HearingChoices, OnScreen, Reading, RetoucheView, Transcriber,
};
use crate::platform::{self, Permission};
use crate::settings::{Settings, Theme};

/// Everything the app holds, whichever window or menu asks.
#[derive(Debug)]
pub(crate) struct Retouche {
    pub(crate) recorder: Recorder,
    pub(crate) recordings: RecordingsFolder,
    pub(crate) settings: Settings,
    controls: watch::Sender<Controls>,
    mistral: Mistral,
}

impl Retouche {
    pub(crate) fn new(settings: PathBuf) -> Self {
        let recordings = RecordingsFolder::default();
        let mistral = Mistral::default();
        let parts = RecorderParts {
            senses: platform::senses(),
            system_speech: platform::system_speech(),
            folder: recordings.clone(),
            mistral: mistral.clone(),
        };
        let settings = Settings::open(settings);
        let saved = settings.get();
        let controls = Controls {
            missing: Permission::missing(),
            has_mistral_key: mistral.has_key(),
            spoken: SpokenLanguages::of(&saved.spoken_languages),
            is_list_hidden: saved.is_list_hidden,
            theme: saved.theme,
            ..Controls::default()
        };
        Self {
            recorder: tauri::async_runtime::block_on(async { Recorder::new(parts) }),
            recordings,
            settings,
            controls: watch::Sender::new(controls),
            mistral,
        }
    }

    pub(crate) fn controls(&self) -> watch::Receiver<Controls> {
        self.controls.subscribe()
    }

    pub(crate) fn view(&self) -> RetoucheView {
        RetoucheView::of(&self.controls.borrow(), &self.recorder.state().borrow())
    }

    pub(crate) fn record(&self) {
        // One can be taken back in the settings of the system at any time.
        self.look_at_permissions();
        self.change(|controls| controls.failure = None);
        let hearing = self.controls.borrow().hearing.clone();
        if let Some(hearing) = hearing.filter(|_| self.view().can_record) {
            let spoken = self.controls.borrow().spoken.clone();
            let continues = self.controls.borrow().conversation_in_sight();
            self.recorder
                .start(HearingSetup { hearing, spoken }, continues);
        }
    }

    pub(crate) fn dismiss_notice(&self) {
        self.recorder.forget_problem();
        self.change(|controls| controls.failure = None);
    }

    pub(crate) fn tell(&self, failure: Failure) {
        self.change(|controls| controls.failure = Some(failure));
    }

    /// False when it is on its way out already.
    pub(crate) fn begin_quitting(&self) -> bool {
        self.controls
            .send_if_modified(|controls| !std::mem::replace(&mut controls.is_quitting, true))
    }

    pub(crate) fn look_at_permissions(&self) {
        let missing = Permission::missing();
        self.change(|controls| controls.missing = missing);
    }

    pub(crate) fn on_screen(&self) -> OnScreen {
        self.controls.borrow().on_screen
    }

    pub(crate) fn set_on_screen(&self, on_screen: OnScreen) {
        self.change(|controls| controls.on_screen = on_screen);
    }

    pub(crate) fn read_as(&self, reading: Reading) {
        self.change(|controls| controls.reading = reading);
    }

    pub(crate) fn open_conversation(&self, id: Option<String>) {
        self.change(|controls| controls.conversation = id);
    }

    pub(crate) fn toggle_list(&self) {
        let is_hidden = !self.controls.borrow().is_list_hidden;
        self.settings
            .change(|saved| saved.is_list_hidden = is_hidden);
        self.change(|controls| controls.is_list_hidden = is_hidden);
    }

    pub(crate) fn set_theme(&self, theme: Theme) {
        self.settings.change(|saved| saved.theme = theme);
        self.change(|controls| controls.theme = theme);
    }

    pub(crate) async fn load_hearings(&self) {
        let speech: Arc<dyn SystemSpeech> = platform::system_speech();
        let last_picked = self.settings.get().hearing;
        let hearing = Hearing::preferred(last_picked.as_deref(), speech.as_ref()).await;
        let choices = HearingChoices {
            multilingual: Hearing::multilingual(),
            languages: speech.languages().await,
            usual_language: speech.preferred(None).await,
        };
        self.change(|controls| {
            controls.choices = Some(choices);
            controls.hearing = hearing;
        });
    }

    /// Nothing for an id no menu offers.
    pub(crate) fn hear_with(&self, id: &str) {
        let found = self
            .controls
            .borrow()
            .choices
            .as_ref()
            .and_then(|choices| choices.find(id));
        if let Some(hearing) = found {
            self.pick(hearing);
        }
    }

    pub(crate) fn toggle_spoken_language(&self, code: &str) {
        let spoken = self.controls.borrow().spoken.toggled(code);
        self.speak(spoken);
    }

    pub(crate) fn speak(&self, spoken: SpokenLanguages) {
        self.settings.change(|saved| {
            saved.spoken_languages = spoken.codes().into_iter().map(str::to_owned).collect();
        });
        self.change(|controls| controls.spoken = spoken);
    }

    /// The way it was last used.
    pub(crate) fn transcribe_with(&self, transcriber: Transcriber) {
        if self.picked_transcriber() == Some(transcriber) {
            return;
        }
        let last_picked = self.settings.get().other_hearing;
        let found = self
            .controls
            .borrow()
            .choices
            .as_ref()
            .and_then(|choices| choices.way_back_to(transcriber, last_picked.as_deref()));
        if let Some(hearing) = found {
            self.pick(hearing);
        }
    }

    fn pick(&self, hearing: Hearing) {
        let before = self.controls.borrow().hearing.clone();
        let left = before.filter(|before| Transcriber::of(before) != Transcriber::of(&hearing));
        self.settings.change(|saved| {
            if let Some(left) = left {
                saved.other_hearing = Some(left.id().to_owned());
            }
            saved.hearing = Some(hearing.id().to_owned());
        });
        self.change(|controls| controls.hearing = Some(hearing));
    }

    fn picked_transcriber(&self) -> Option<Transcriber> {
        self.controls.borrow().hearing.as_ref().map(Transcriber::of)
    }

    pub(crate) async fn save_mistral_key(&self, key: &str) -> Result<(), MistralKeyProblem> {
        self.mistral.save_key(key).await?;
        self.recorder.forget_problem();
        self.change(|controls| controls.has_mistral_key = true);
        Ok(())
    }

    /// Can wait on the person, when the system asks them first.
    pub(crate) fn forget_mistral_key(&self) {
        if let Err(error) = self.mistral.forget_key() {
            tracing::error!(%error, "the Mistral key is still there");
            self.tell(Failure::MistralKeyNotForgotten);
        } else {
            self.change(|controls| controls.has_mistral_key = false);
        }
    }

    fn change(&self, change: impl FnOnce(&mut Controls)) {
        self.controls.send_if_modified(|controls| {
            let before = controls.clone();
            change(controls);
            *controls != before
        });
    }
}
