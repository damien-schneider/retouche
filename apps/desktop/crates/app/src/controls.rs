use retouche_core::recorder::{RecorderProblem, RecorderState};
use retouche_core::speech::{Hearing, SpeechLanguage, SpokenLanguages};
use serde::Serialize;
use specta::Type;
use tauri_specta::Event;

use crate::platform::Permission;
use crate::settings::Theme;

/// Of the windows of Retouche. Its icon stays in the menu bar whichever it is.
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq)]
pub(crate) enum OnScreen {
    Nothing,
    #[default]
    Bar,
    Transcript,
}

/// How the transcript shows a recording.
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub(crate) enum Reading {
    #[default]
    Timeline,
    ExactText,
}

/// What the bar and the menus act on, besides the recorder.
#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct Controls {
    /// What the system still has to allow before anything can be recorded.
    pub(crate) missing: Vec<Permission>,
    /// `None` until the system has told its languages.
    pub(crate) choices: Option<HearingChoices>,
    pub(crate) hearing: Option<Hearing>,
    pub(crate) has_mistral_key: bool,
    pub(crate) spoken: SpokenLanguages,
    pub(crate) on_screen: OnScreen,
    pub(crate) reading: Reading,
    /// The one the page of the transcript reads, by the id of its first recording. `None` for a new one.
    pub(crate) conversation: Option<String>,
    pub(crate) is_list_hidden: bool,
    pub(crate) theme: Theme,
    pub(crate) failure: Option<Failure>,
    /// Asked to quit, it leaves once the last words are written.
    pub(crate) is_quitting: bool,
}

impl Controls {
    /// The conversation to go on with. With none in sight, the person can't mean one.
    pub(crate) fn conversation_in_sight(&self) -> Option<String> {
        match self.on_screen {
            OnScreen::Transcript => self.conversation.clone(),
            OnScreen::Bar | OnScreen::Nothing => None,
        }
    }
}

/// Who makes what turns the voice into words. Each has ways to do it: a place, or a language.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(crate) enum Transcriber {
    Mistral,
    Apple,
}

impl Transcriber {
    pub(crate) const ALL: [Self; 2] = [Self::Mistral, Self::Apple];

    pub(crate) const fn of(hearing: &Hearing) -> Self {
        match hearing {
            Hearing::System(_) => Self::Apple,
            Hearing::Mistral | Hearing::MistralOnThisComputer => Self::Mistral,
        }
    }

    pub(crate) const fn name(self) -> &'static str {
        match self {
            Self::Mistral => "Mistral",
            Self::Apple => "Apple",
        }
    }
}

#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct HearingChoices {
    pub(crate) multilingual: Vec<Hearing>,
    pub(crate) languages: Vec<SpeechLanguage>,
    /// The language of the system, for who never picked one.
    pub(crate) usual_language: Option<SpeechLanguage>,
}

impl HearingChoices {
    pub(crate) fn ways(&self, transcriber: Transcriber) -> Vec<Hearing> {
        match transcriber {
            Transcriber::Mistral => self.multilingual.clone(),
            Transcriber::Apple => self
                .languages
                .iter()
                .cloned()
                .map(Hearing::System)
                .collect(),
        }
    }

    /// The way last picked, else the usual one.
    pub(crate) fn way_back_to(
        &self,
        transcriber: Transcriber,
        last_picked: Option<&str>,
    ) -> Option<Hearing> {
        last_picked
            .and_then(|id| self.find(id))
            .filter(|hearing| Transcriber::of(hearing) == transcriber)
            .or_else(|| match transcriber {
                Transcriber::Mistral => self.multilingual.first().cloned(),
                Transcriber::Apple => self.usual_language.clone().map(Hearing::System),
            })
    }

    pub(crate) fn find(&self, id: &str) -> Option<Hearing> {
        let languages = self.languages.iter().cloned().map(Hearing::System);
        self.multilingual
            .iter()
            .cloned()
            .chain(languages)
            .find(|hearing| hearing.id() == id)
    }
}

/// Something asked that did not happen.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub(crate) enum Failure {
    MistralKeyNotForgotten,
    PromptNotCopied,
}

/// What stands above the buttons of the bar: what keeps the person from recording, or went wrong.
#[derive(Clone, Debug, PartialEq, Serialize, Type)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub(crate) enum Notice {
    Permissions { missing: Vec<Permission> },
    MistralKey { is_refused: bool },
    Recording { problem: RecorderProblem },
    Failure { failure: Failure },
}

/// What the pages show of the transcript, whatever it is that is read.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub(crate) struct TranscriptView {
    pub(crate) is_open: bool,
    /// The recordings, beside the one that is read.
    pub(crate) is_list_shown: bool,
    pub(crate) reading: Reading,
}

/// What the bar writes on each side of the orb.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Picked {
    transcriber: &'static str,
    way: String,
    has_other_ways: bool,
}

/// All the pages show of the app. Sent to them each time it changes.
#[derive(Clone, Debug, Event, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub(crate) struct RetoucheView {
    pub(crate) recorder: RecorderState,
    pub(crate) notice: Option<Notice>,
    pub(crate) hearing: Option<Hearing>,
    pub(crate) picked: Option<Picked>,
    pub(crate) can_record: bool,
    pub(crate) is_quitting: bool,
    /// Until then, who hears is not known, and a bar shown without it would soon move its buttons.
    pub(crate) is_ready: bool,
    pub(crate) transcript: TranscriptView,
    /// The finished conversation in sight, which the prompt for an agent is then about.
    pub(crate) prompted_conversation: Option<String>,
    pub(crate) theme: Theme,
}

impl RetoucheView {
    pub(crate) fn of(controls: &Controls, recorder: &RecorderState) -> Self {
        // Between the last words and the end of the app, nothing can start again.
        let recorder = if controls.is_quitting {
            &RecorderState::Stopping
        } else {
            recorder
        };
        let notice = notice(controls, recorder);
        let is_kept_from_recording = matches!(
            notice,
            Some(Notice::Permissions { .. } | Notice::MistralKey { .. })
        );
        Self {
            recorder: recorder.clone(),
            hearing: controls.hearing.clone(),
            picked: controls.hearing.as_ref().map(|hearing| Picked {
                transcriber: Transcriber::of(hearing).name(),
                way: way(hearing).to_owned(),
                has_other_ways: has_other_ways(controls, hearing),
            }),
            can_record: controls.hearing.is_some()
                && !is_kept_from_recording
                && !controls.is_quitting,
            is_quitting: controls.is_quitting,
            is_ready: controls.choices.is_some(),
            transcript: TranscriptView {
                is_open: controls.on_screen == OnScreen::Transcript,
                is_list_shown: !controls.is_list_hidden,
                reading: controls.reading,
            },
            prompted_conversation: matches!(recorder, RecorderState::Idle { .. })
                .then(|| controls.conversation_in_sight())
                .flatten(),
            theme: controls.theme,
            notice,
        }
    }

    /// What is recorded stays in view: a page that says to click Record would lie.
    pub(crate) const fn can_start_conversation(&self) -> bool {
        matches!(self.recorder, RecorderState::Idle { .. })
    }

    pub(crate) const fn has_something_to_type(&self) -> bool {
        matches!(self.notice, Some(Notice::MistralKey { .. }))
    }
}

fn notice(controls: &Controls, recorder: &RecorderState) -> Option<Notice> {
    let problem = match recorder {
        RecorderState::Idle { problem } => problem.clone(),
        _ => None,
    };
    if !controls.missing.is_empty() {
        let missing = controls.missing.clone();
        return Some(Notice::Permissions { missing });
    }
    let is_refused = problem == Some(RecorderProblem::MistralKeyRefused);
    if controls.hearing == Some(Hearing::Mistral) && (is_refused || !controls.has_mistral_key) {
        return Some(Notice::MistralKey { is_refused });
    }
    problem
        .map(|problem| Notice::Recording { problem })
        .or_else(|| controls.failure.map(|failure| Notice::Failure { failure }))
}

/// As its menu writes it, under a title that says who hears.
pub(crate) fn name(hearing: &Hearing) -> &str {
    match hearing {
        Hearing::System(language) => &language.name,
        Hearing::Mistral => "Mistral, online",
        Hearing::MistralOnThisComputer => "Mistral, on this Mac",
    }
}

/// Beside the name of its transcriber.
fn way(hearing: &Hearing) -> &str {
    match hearing {
        Hearing::System(language) => &language.short_name,
        Hearing::Mistral => "Online",
        Hearing::MistralOnThisComputer => "On This Mac",
    }
}

/// Left to itself, it finds one for each sentence, and can take French for Russian.
pub(crate) fn takes_spoken_languages(hearing: &Hearing) -> bool {
    *hearing == Hearing::Mistral
}

fn has_other_ways(controls: &Controls, hearing: &Hearing) -> bool {
    takes_spoken_languages(hearing)
        || controls
            .choices
            .as_ref()
            .is_some_and(|choices| choices.ways(Transcriber::of(hearing)).len() > 1)
}

/// In the menu of the ways, where a language has the room for its country.
pub(crate) fn way_in_menu(hearing: &Hearing) -> &str {
    match hearing {
        Hearing::System(language) => &language.name,
        _ => way(hearing),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const IDLE: RecorderState = RecorderState::Idle { problem: None };

    fn language(id: &str) -> SpeechLanguage {
        SpeechLanguage {
            id: id.into(),
            name: format!("{id}, whole"),
            short_name: id.into(),
        }
    }

    fn french() -> Hearing {
        Hearing::System(language("fr-FR"))
    }

    fn ready(hearing: Hearing) -> Controls {
        Controls {
            hearing: Some(hearing),
            ..Controls::default()
        }
    }

    #[test]
    fn nothing_is_recorded_until_the_system_allows_everything() {
        let controls = Controls {
            missing: vec![Permission::Screen],
            ..ready(french())
        };
        let view = RetoucheView::of(&controls, &IDLE);
        assert!(!view.can_record);
        let missing = vec![Permission::Screen];
        assert_eq!(view.notice, Some(Notice::Permissions { missing }));
        assert!(RetoucheView::of(&ready(french()), &IDLE).can_record);
    }

    #[test]
    fn on_its_way_out_it_stays_stopping_and_records_nothing_more() {
        let controls = Controls {
            is_quitting: true,
            ..ready(french())
        };
        let view = RetoucheView::of(&controls, &IDLE);
        assert_eq!(view.recorder, RecorderState::Stopping);
        assert!(!view.can_record);
    }

    #[test]
    fn only_a_conversation_in_sight_is_gone_on_with() {
        let reading = |on_screen| Controls {
            conversation: Some("20261227-140000000".into()),
            on_screen,
            ..Controls::default()
        };
        assert_eq!(
            reading(OnScreen::Transcript)
                .conversation_in_sight()
                .as_deref(),
            Some("20261227-140000000")
        );
        assert_eq!(reading(OnScreen::Bar).conversation_in_sight(), None);
        assert_eq!(reading(OnScreen::Nothing).conversation_in_sight(), None);
    }

    #[test]
    fn the_prompt_is_about_what_is_read_until_something_is_recorded() {
        let controls = Controls {
            conversation: Some("20261227-140000000".into()),
            on_screen: OnScreen::Transcript,
            ..ready(french())
        };
        let prompted = |recorder| RetoucheView::of(&controls, &recorder).prompted_conversation;
        assert_eq!(prompted(IDLE).as_deref(), Some("20261227-140000000"));
        assert_eq!(prompted(RecorderState::Stopping), None);
    }

    #[test]
    fn only_mistral_online_asks_for_a_key() {
        let without_key = RetoucheView::of(&ready(Hearing::Mistral), &IDLE);
        assert_eq!(
            without_key.notice,
            Some(Notice::MistralKey { is_refused: false })
        );
        assert!(without_key.has_something_to_type());
        for hearing in [french(), Hearing::MistralOnThisComputer] {
            assert_eq!(RetoucheView::of(&ready(hearing), &IDLE).notice, None);
        }
    }

    #[test]
    fn a_refused_key_is_asked_for_again_and_another_problem_lets_record() {
        let controls = Controls {
            has_mistral_key: true,
            ..ready(Hearing::Mistral)
        };
        let after = |problem| {
            let recorder = RecorderState::Idle {
                problem: Some(problem),
            };
            RetoucheView::of(&controls, &recorder)
        };
        let refused = after(RecorderProblem::MistralKeyRefused);
        assert_eq!(
            refused.notice,
            Some(Notice::MistralKey { is_refused: true })
        );
        assert!(!refused.can_record);
        assert!(after(RecorderProblem::Disk).can_record);
    }

    #[test]
    fn a_choice_is_found_by_the_id_its_menu_gives() {
        let choices = HearingChoices {
            multilingual: vec![Hearing::Mistral],
            languages: vec![language("fr-FR")],
            usual_language: None,
        };
        assert_eq!(choices.find("fr-FR"), Some(french()));
        assert_eq!(choices.find("mistral"), Some(Hearing::Mistral));
        assert_eq!(choices.find("de-DE"), None);
    }

    #[test]
    fn going_back_to_a_transcriber_finds_how_it_was_last_used() {
        let choices = HearingChoices {
            multilingual: vec![Hearing::Mistral, Hearing::MistralOnThisComputer],
            languages: vec![language("de-DE"), language("fr-FR")],
            usual_language: Some(language("de-DE")),
        };
        let back = |transcriber, last| choices.way_back_to(transcriber, last);
        // A voice kept on this Mac must not go online on the way back.
        assert_eq!(
            back(Transcriber::Mistral, Some("mistral-on-this-mac")),
            Some(Hearing::MistralOnThisComputer)
        );
        assert_eq!(back(Transcriber::Apple, Some("fr-FR")), Some(french()));
        for never_used in [None, Some("mistral"), Some("gone")] {
            assert_eq!(
                back(Transcriber::Apple, never_used),
                Some(Hearing::System(language("de-DE")))
            );
        }
        assert_eq!(back(Transcriber::Mistral, None), Some(Hearing::Mistral));
    }
}
