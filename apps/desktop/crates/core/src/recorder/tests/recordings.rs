use serde_json::{Value, json};

use super::fakes::{FakeSenses, Scene, Speech, french, pass, said, sighting};
use crate::recorder::RecorderState;
use crate::speech::Heard;

fn of_type<'a>(written: &'a [Value], kind: &str) -> Vec<&'a Value> {
    written
        .iter()
        .filter(|event| event["type"] == kind)
        .collect()
}

fn speaking(text: &str) -> Heard {
    Heard::Speaking(text.into())
}

#[tokio::test(start_paused = true)]
async fn what_was_pointed_at_said_and_pictured_is_kept_in_the_order_an_agent_reads_it() {
    let scene = Scene::hearing(Speech {
        heard: vec![
            (600, speaking("ce")),
            (900, speaking("ce bouton")),
            (1500, said("bouton", 700)),
            (3500, said("titre", 3000)),
        ],
        ..Speech::default()
    });
    scene.senses.point_at(sighting("Save", 1));
    scene.start().await;
    pass(2000).await;
    scene.senses.point_at(sighting("Title", 2));
    pass(2000).await;
    scene.senses.click();
    scene.senses.let_go_after(80.0);
    pass(200).await;
    scene.recorder.finish_writing().await;

    let types = scene.written_types();
    assert_eq!(types.first().unwrap(), "started");
    assert_eq!(types.last().unwrap(), "ended");
    let written = scene.written();
    assert_eq!(written[0]["language"], "fr-FR");
    assert_eq!(of_type(&written, "focused").len(), 1);
    assert_eq!(of_type(&written, "speaking").len(), 1);
    let ids: Vec<_> = of_type(&written, "pointed")
        .iter()
        .map(|event| &event["id"])
        .collect();
    assert_eq!(ids, ["m1", "m2"]);
    assert_eq!(of_type(&written, "clicked")[0]["moment"], "m2");
    let selected = of_type(&written, "selected");
    assert_eq!(selected.len(), 1);
    assert_eq!(selected[0]["text"], "const total = 0;");

    let said_at = types.iter().position(|kind| kind == "said").unwrap();
    assert_eq!(written[said_at - 1]["type"], "pictured");
    assert_eq!(written[said_at - 1]["moment"], "m1");
    let left = of_type(&written, "left")[0];
    assert_eq!(left["moment"], "m1");
    let left_at = left["atMs"].as_u64().unwrap();
    let words = of_type(&written, "said");
    assert!(words[0]["words"][0]["atMs"].as_u64().unwrap() < left_at);
    assert!(words[1]["words"][0]["atMs"].as_u64().unwrap() > left_at);
}

/// Someone says a sentence that ends at 1500 ms, points at a button at 3000 ms, and clicks it.
async fn clicking_after_words(click_at_ms: u64) -> Vec<Value> {
    let scene = Scene::hearing(Speech {
        heard: vec![(1500, said("quand je clique là", 1500))],
        ..Speech::default()
    });
    scene.start().await;
    pass(3000).await;
    scene.senses.point_at(sighting("Save", 1));
    pass(click_at_ms - 3000).await;
    scene.senses.click();
    pass(1000).await;
    scene.recorder.finish_writing().await;
    scene.written()
}

#[tokio::test(start_paused = true)]
async fn what_a_click_just_after_the_words_led_to_is_pictured_with_its_element() {
    let written = clicking_after_words(5000).await;
    let pictured = of_type(&written, "pictured");
    assert_eq!(pictured[0]["colors"], json!(["#ff6900"]));
    let resulted = of_type(&written, "resulted");
    assert_eq!(resulted.len(), 1);
    assert_eq!(resulted[0]["moment"], "m1");
    assert_eq!(resulted[0]["picture"], "m1-after.jpg");
}

#[tokio::test(start_paused = true)]
async fn a_click_nobody_said_anything_about_is_not_pictured() {
    let written = clicking_after_words(9000).await;
    assert_eq!(of_type(&written, "clicked").len(), 1);
    assert_eq!(of_type(&written, "pictured").len(), 0);
    assert_eq!(of_type(&written, "resulted").len(), 0);
}

#[tokio::test(start_paused = true)]
async fn words_said_after_a_click_keep_what_the_last_one_led_to() {
    let scene = Scene::hearing(Speech {
        heard: vec![(3000, said("tu vois, ça bug", 2500))],
        ..Speech::default()
    });
    scene.senses.point_at(sighting("Save", 1));
    scene.start().await;
    pass(500).await;
    scene.senses.click();
    pass(300).await;
    scene.senses.click();
    pass(3000).await;
    scene.recorder.finish_writing().await;

    let written = scene.written();
    let clicks = of_type(&written, "clicked");
    let resulted = of_type(&written, "resulted");
    assert_eq!((clicks.len(), resulted.len()), (2, 1));
    assert_eq!(resulted[0]["atMs"], clicks[1]["atMs"]);
}

#[tokio::test(start_paused = true)]
async fn what_is_copied_by_hand_in_an_app_that_hides_its_selection_is_kept() {
    let scene = Scene::hearing(Speech::one_word());
    scene.start().await;
    pass(1000).await;
    scene.senses.copy("error: no such file");
    pass(1000).await;
    scene.recorder.finish_writing().await;
    let written = scene.written();
    let selected = of_type(&written, "selected");
    assert_eq!(selected.len(), 1);
    assert_eq!(selected[0]["text"], "error: no such file");
}

#[tokio::test(start_paused = true)]
async fn a_mouse_that_selects_nothing_copies_nothing() {
    let scene = Scene::hearing(Speech::one_word());
    scene.start().await;
    scene.senses.let_go_after(0.0);
    pass(100).await;
    scene.recorder.finish_writing().await;
    assert!(!scene.written_types().contains(&"selected".to_owned()));
}

#[tokio::test(start_paused = true)]
async fn the_state_goes_from_the_download_to_the_lines_written() {
    let scene = Scene::hearing(Speech::default());
    scene.recorder.start(french(), None);
    scene
        .wait_for(|state| {
            *state
                == RecorderState::Preparing {
                    download: Some(0.5),
                }
        })
        .await;
    assert!(!scene.recorder.is_writing());
    scene
        .wait_for(|state| {
            matches!(
                state,
                RecorderState::Recording {
                    seconds: 2,
                    lines_written: 2,
                    ..
                }
            )
        })
        .await;
    assert!(scene.recorder.is_writing());
    scene.recorder.finish_writing().await;
    assert_eq!(scene.problem().await, None);
}

#[tokio::test(start_paused = true)]
async fn the_outline_and_the_captions_leave_with_the_recording() {
    let scene = Scene::hearing(Speech {
        heard: vec![(500, speaking("ce bouton"))],
        ..Speech::default()
    });
    scene.senses.point_at(sighting("Save", 1));
    scene.start().await;
    pass(1000).await;
    let (pointed, captions) = (scene.recorder.pointed(), scene.recorder.captions());
    assert!(pointed.borrow().is_some());
    assert_eq!(captions.borrow().lines().len(), 1);

    scene.recorder.finish_writing().await;
    assert!(pointed.borrow().is_none());
    assert_eq!(captions.borrow().lines().len(), 0);
}

#[tokio::test(start_paused = true)]
async fn the_level_follows_the_voice_and_falls_silent_with_the_microphone() {
    let scene = Scene::hearing(Speech {
        last_words: Some(said("trop petit", 900)),
        ..Speech::default()
    });
    let level = scene.recorder.voice_level();
    scene.start().await;
    for loud in [0.5, 0.25] {
        scene.senses.speak(loud);
        pass(10).await;
        assert!((*level.borrow() - loud).abs() < f32::EPSILON);
    }
    scene.recorder.finish_writing().await;
    assert!(level.borrow().abs() < f32::EPSILON);
}

#[tokio::test(start_paused = true)]
async fn captions_leave_a_while_after_the_last_word() {
    let scene = Scene::hearing(Speech {
        heard: vec![(500, said("ce bouton", 100))],
        ..Speech::default()
    });
    scene.start().await;
    let captions = scene.recorder.captions();
    pass(4000).await;
    assert_eq!(captions.borrow().lines().len(), 1);
    pass(1000).await;
    assert_eq!(captions.borrow().lines().len(), 0);
}

#[tokio::test(start_paused = true)]
async fn going_on_with_a_conversation_is_told_in_a_recording_of_its_own() {
    let scene = Scene::hearing(Speech::one_word());
    scene.start().await;
    pass(100).await;
    scene.recorder.finish_writing().await;
    assert_eq!(scene.written()[0].get("continues"), None);
    let first = "20261227-140000000".to_owned();
    let_a_millisecond_go_by();
    scene.recorder.start(french(), Some(first.clone()));
    scene
        .wait_for(|state| matches!(state, RecorderState::Recording { .. }))
        .await;
    pass(100).await;
    scene.recorder.finish_writing().await;
    assert_eq!(scene.recordings(), 2);
    assert_eq!(scene.written()[0]["continues"], json!(first));
}

/// On the clock of the system, which names recordings: the one of the tests is paused.
fn let_a_millisecond_go_by() {
    std::thread::sleep(std::time::Duration::from_millis(2));
}

#[tokio::test(start_paused = true)]
async fn starting_twice_makes_one_recording_and_stopping_none_does_nothing() {
    let scene = Scene::new(FakeSenses::default(), Some(Speech::one_word()));
    scene.recorder.stop();
    assert_eq!(scene.problem().await, None);
    scene.recorder.start(french(), None);
    scene.start().await;
    pass(100).await;
    scene.recorder.finish_writing().await;
    let recordings = scene.folder.path().join("screen").read_dir().unwrap();
    assert_eq!(recordings.count(), 1);
}

#[test]
fn the_page_reads_the_state_by_its_kind() {
    let recording = RecorderState::Recording {
        id: "20260102-030405678".into(),
        seconds: 3,
        lines_written: 4,
    };
    assert_eq!(
        serde_json::to_value(recording).unwrap(),
        json!({ "kind": "recording", "id": "20260102-030405678", "seconds": 3, "linesWritten": 4 })
    );
    let idle = RecorderState::Idle {
        problem: Some(crate::recorder::RecorderProblem::Mistral {
            reason: "Too many requests".into(),
        }),
    };
    assert_eq!(
        serde_json::to_value(idle).unwrap(),
        json!({ "kind": "idle", "problem": { "kind": "mistral", "reason": "Too many requests" } })
    );
}
