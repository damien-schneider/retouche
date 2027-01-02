use std::fs;

use super::fakes::{FakeSenses, Scene, Speech, french, hearing_with, pass, said, sighting};
use crate::recorder::{RecorderProblem, RecorderState};
use crate::senses::MicrophoneMissing;
use crate::speech::{Hearing, ListenError};

#[tokio::test(start_paused = true)]
async fn the_last_words_are_written_after_the_stop() {
    let scene = Scene::hearing(Speech {
        last_words: Some(said("trop petit", 900)),
        ..Speech::default()
    });
    scene.start().await;
    pass(1000).await;
    scene.recorder.finish_writing().await;
    let types = scene.written_types();
    assert_eq!(types[types.len() - 2..], ["said", "ended"]);
}

#[tokio::test(start_paused = true)]
async fn a_picture_still_being_taken_at_the_stop_is_written_before_its_words() {
    let scene = Scene::hearing(Speech {
        last_words: Some(said("ce bouton", 900)),
        ..Speech::default()
    });
    scene.senses.camera.shut();
    scene.senses.point_at(sighting("Save", 1));
    scene.start().await;
    // Time stands still while a picture is being taken.
    tokio::time::resume();
    let mut state = scene.recorder.state();
    let is_pointed = |state: &RecorderState| {
        matches!(
            state,
            RecorderState::Recording {
                lines_written: 3..,
                ..
            }
        )
    };
    state.wait_for(is_pointed).await.unwrap();
    scene.recorder.stop();
    assert_eq!(*scene.recorder.state().borrow(), RecorderState::Stopping);
    assert!(scene.recorder.is_writing());
    scene.senses.camera.open();
    scene.recorder.finish_writing().await;
    let types = scene.written_types();
    assert_eq!(
        types[types.len() - 4..],
        ["pictured", "said", "left", "ended"]
    );
}

#[tokio::test(start_paused = true)]
async fn a_sense_that_crashes_loses_no_word() {
    let crashing = FakeSenses {
        crashes: true,
        ..FakeSenses::default()
    };
    let speech = Speech {
        heard: vec![(500, said("ce bouton", 100))],
        ..Speech::default()
    };
    let scene = Scene::new(crashing, Some(speech));
    scene.start().await;
    pass(1000).await;
    scene.recorder.finish_writing().await;
    assert_eq!(scene.written_types(), ["started", "said", "ended"]);
    assert_eq!(scene.problem().await, None);
}

#[tokio::test(start_paused = true)]
async fn a_listener_that_fails_ends_the_recording_with_what_it_had_heard() {
    let scene = Scene::hearing(Speech {
        heard: vec![(500, said("ce bouton", 100))],
        ends: Err(ListenError::Microphone(MicrophoneMissing)),
        ..Speech::default()
    });
    scene.start().await;
    assert_eq!(scene.problem().await, Some(RecorderProblem::Microphone));
    let types = scene.written_types();
    assert!(types.contains(&"said".to_owned()));
    assert_eq!(types.last().unwrap(), "ended");

    scene.recorder.forget_problem();
    assert_eq!(scene.problem().await, None);
}

#[tokio::test(start_paused = true)]
async fn what_is_missing_to_start_is_told() {
    let deaf = FakeSenses {
        has_no_microphone: true,
        ..FakeSenses::default()
    };
    let scene = Scene::new(deaf, Some(Speech::default()));
    scene.recorder.start(french(), None);
    assert_eq!(scene.problem().await, Some(RecorderProblem::Microphone));

    let scene = Scene::new(FakeSenses::default(), None);
    scene.recorder.start(french(), None);
    assert_eq!(scene.problem().await, Some(RecorderProblem::Language));
    scene.recorder.start(hearing_with(Hearing::Mistral), None);
    let unreadable = Some(RecorderProblem::MistralKeyUnreadable);
    assert_eq!(scene.problem().await, unreadable);
}

#[tokio::test(start_paused = true)]
async fn a_folder_that_can_not_be_made_is_a_problem_of_the_disk() {
    let scene = Scene::hearing(Speech::default());
    fs::write(scene.folder.path().join("screen"), "in the way").unwrap();
    scene.recorder.start(french(), None);
    assert_eq!(scene.problem().await, Some(RecorderProblem::Disk));
}

#[tokio::test(start_paused = true)]
async fn a_disk_that_fails_stops_the_recording() {
    let scene = Scene::hearing(Speech {
        heard: vec![(2000, said("ce bouton", 1500))],
        ..Speech::default()
    });
    scene.senses.point_at(sighting("Save", 1));
    scene.start().await;
    pass(1000).await;
    // The pictures have no folder to go to.
    fs::remove_dir_all(scene.folder.path().join("screen")).unwrap();
    assert_eq!(scene.problem().await, Some(RecorderProblem::Disk));
}

#[tokio::test(start_paused = true)]
async fn left_alone_it_stops_by_itself() {
    let scene = Scene::hearing(Speech::one_word());
    scene.start().await;
    pass(29 * 60 * 1000).await;
    assert!(scene.recorder.is_writing());
    pass(2 * 60 * 1000).await;
    assert_eq!(scene.problem().await, None);
    assert_eq!(scene.written_types().last().unwrap(), "ended");
}

#[tokio::test(start_paused = true)]
async fn a_recording_without_a_word_is_gone_once_it_stops() {
    let scene = Scene::hearing(Speech::default());
    scene.senses.point_at(sighting("Save", 1));
    scene.start().await;
    pass(1000).await;
    scene.senses.click();
    pass(1000).await;
    assert_eq!(scene.recordings(), 1);
    scene.recorder.stop();
    assert_eq!(scene.problem().await, None);
    assert_eq!(scene.recordings(), 0);
}

#[tokio::test(start_paused = true)]
async fn cancelled_while_a_language_downloads_it_records_nothing() {
    let scene = Scene::hearing(Speech::default());
    scene.recorder.start(french(), None);
    scene
        .wait_for(|state| matches!(state, RecorderState::Preparing { download: Some(_) }))
        .await;
    scene.recorder.stop();
    assert_eq!(scene.problem().await, None);
    pass(1000).await;
    assert_eq!(scene.problem().await, None);
    assert_eq!(scene.recordings(), 0);
    scene.start().await;
}

#[tokio::test(start_paused = true)]
async fn cancelled_while_the_microphone_opens_it_closes_it_and_records_nothing() {
    let scene = Scene::hearing(Speech::default());
    scene.senses.microphone.shut();
    scene.recorder.start(french(), None);
    pass(90).await;
    // Time stands still while the microphone opens.
    tokio::time::resume();
    pass(100).await;
    scene.recorder.stop();
    scene.senses.microphone.open();
    assert_eq!(scene.problem().await, None);
    assert_eq!(scene.recordings(), 0);
    assert!(scene.senses.mouse.lock().unwrap().is_none());
}
