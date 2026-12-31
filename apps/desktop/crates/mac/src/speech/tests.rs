//! Speaks to the transcriber with a synthetic voice from a file, so no microphone opens. A test
//! whose language is not on this Mac is skipped: it never downloads one.

use std::fs;
use std::process::Command;

use retouche_core::recording::Utterance;
use retouche_core::senses::MicrophoneMissing;
use retouche_core::speech::{AudioPiece, Heard, ListenError, Listener, SystemSpeech};
use tokio::sync::{mpsc, watch};

use super::AppleSpeech;
use super::bridge::{self, Languages};
use super::listener::AppleListener;

struct Voice {
    language: &'static str,
    name: &'static str,
}

const ENGLISH: Voice = Voice {
    language: "en-US",
    name: "Samantha",
};
const FRENCH: Voice = Voice {
    language: "fr-FR",
    name: "Thomas",
};

impl Voice {
    async fn is_heard(&self) -> bool {
        let installed = bridge::languages(Languages::Installed).await;
        installed
            .iter()
            .any(|language| language.id == self.language)
    }

    fn pieces(&self, saying: &str) -> Vec<AudioPiece> {
        let folder = tempfile::tempdir().unwrap();
        let file = folder.path().join("voice.wav");
        let spoken = Command::new("/usr/bin/say")
            .args(["-v", self.name, "--file-format=WAVE"])
            .args(["--data-format=LEI16@16000", "-o"])
            .args([file.as_os_str(), saying.as_ref()])
            .status()
            .unwrap();
        assert!(spoken.success(), "macOS has no voice named {}", self.name);
        samples_in(&fs::read(&file).unwrap())
            .chunks(1600)
            .map(piece)
            .collect()
    }
}

/// The samples of a WAVE file follow the name and the size of its `data` part.
fn samples_in(wave: &[u8]) -> Vec<i16> {
    let data = wave.windows(4).position(|name| name == b"data").unwrap();
    let (samples, _) = wave[data + 8..].as_chunks();
    samples
        .iter()
        .map(|sample| i16::from_le_bytes(*sample))
        .collect()
}

#[expect(clippy::cast_precision_loss, reason = "1600 samples at most")]
fn piece(samples: &[i16]) -> AudioPiece {
    let squares: f32 = samples
        .iter()
        .map(|sample| (f32::from(*sample) / 32_768.0).powi(2))
        .sum();
    AudioPiece {
        samples: samples.to_vec(),
        level: (squares / samples.len() as f32).sqrt(),
    }
}

async fn heard_from(
    voice: &Voice,
    audio: Vec<Result<AudioPiece, MicrophoneMissing>>,
) -> (Vec<Heard>, Result<(), ListenError>) {
    let (pieces, audio_pieces) = mpsc::unbounded_channel();
    for piece in audio {
        pieces.send(piece).unwrap();
    }
    drop(pieces);
    let (tell, mut heard) = mpsc::unbounded_channel();
    let listener = Box::new(AppleListener::new(voice.language.to_owned()));
    let ended = listener.listen(audio_pieces, tell).await;
    let heard = std::iter::from_fn(|| heard.try_recv().ok()).collect();
    (heard, ended)
}

fn said(heard: Vec<Heard>) -> Vec<Utterance> {
    heard
        .into_iter()
        .filter_map(|heard| match heard {
            Heard::Said(utterance) => Some(utterance),
            Heard::Speaking(_) | Heard::Quiet => None,
        })
        .collect()
}

macro_rules! skip_unless_heard {
    ($voice:expr) => {
        if !$voice.is_heard().await {
            use std::io::Write as _;
            // Written past the capture of the test, which would hide it.
            writeln!(
                std::io::stderr(),
                "SKIPPED: {} speech is not installed on this Mac",
                $voice.language
            )
            .unwrap();
            return;
        }
    };
}

/// A transcriber told where a sentence ends often hears the next one as "....", or gives all of its
/// words one time.
#[tokio::test]
async fn no_sentence_is_lost_and_each_of_its_words_keeps_its_own_time() {
    skip_unless_heard!(ENGLISH);
    let audio = ENGLISH.pieces(
        "Make this button bigger. [[slnc 1200]] And this price should be green. [[slnc 1200]] \
         Remove that picture. [[slnc 1200]]",
    );

    let (heard, ended) = heard_from(&ENGLISH, audio.into_iter().map(Ok).collect()).await;

    assert_eq!(ended, Ok(()));
    let words: Vec<_> = said(heard)
        .into_iter()
        .flat_map(|sentence| sentence.words)
        .collect();
    assert!(
        words.is_sorted_by(|one, next| one.at_ms < next.at_ms),
        "{words:?}"
    );
    let at = |wanted| {
        let word = words.iter().find(|word| word.text.starts_with(wanted));
        word.unwrap_or_else(|| panic!("no {wanted} in {words:?}"))
            .at_ms
    };
    assert!(at("price") - at("button") > 1500);
    assert!(at("picture") - at("price") > 1500);
}

#[tokio::test]
async fn each_pause_ends_an_utterance() {
    skip_unless_heard!(FRENCH);
    let audio = FRENCH.pieces("Ce bouton est trop petit. [[slnc 1500]] Et ce titre aussi.");

    let (heard, ended) = heard_from(&FRENCH, audio.into_iter().map(Ok).collect()).await;

    assert_eq!(ended, Ok(()));
    assert!(matches!(heard.first(), Some(Heard::Speaking(_))));
    let said = said(heard);
    let [first, second] = said.as_slice() else {
        panic!("not two utterances: {said:?}");
    };
    assert!(first.words.iter().any(|word| word.text == "bouton"));
    assert!(
        second
            .words
            .iter()
            .any(|word| word.text.starts_with("titre"))
    );
    assert!(second.start_ms - first.end_ms > 700);
}

#[tokio::test]
async fn a_recording_stopped_before_anyone_talks_ends_with_no_words() {
    skip_unless_heard!(ENGLISH);

    assert_eq!(heard_from(&ENGLISH, Vec::new()).await, (Vec::new(), Ok(())));
}

#[tokio::test]
async fn what_was_said_before_the_microphone_went_is_kept_and_the_loss_is_told() {
    skip_unless_heard!(ENGLISH);
    let mut audio: Vec<_> = ENGLISH
        .pieces("Make this button bigger.")
        .into_iter()
        .map(Ok)
        .collect();
    audio.push(Err(MicrophoneMissing));

    let (heard, ended) = heard_from(&ENGLISH, audio).await;

    assert_eq!(ended, Err(ListenError::Microphone(MicrophoneMissing)));
    assert_eq!(said(heard).len(), 1);
}

#[tokio::test]
async fn a_language_already_there_is_heard_without_a_download() {
    skip_unless_heard!(ENGLISH);
    let (tell, downloaded) = watch::channel(None);
    let english = AppleSpeech
        .preferred(Some(ENGLISH.language.to_owned()))
        .await
        .unwrap();
    assert_eq!(english.id, ENGLISH.language);

    let listener = AppleSpeech.listener(english, tell).await;

    assert!(listener.is_ok());
    assert_eq!(*downloaded.borrow(), None);
}

#[tokio::test]
async fn a_language_no_mac_hears_is_not_installed() {
    let (tell, _) = watch::channel(None);
    let mut klingon = AppleSpeech.languages().await.remove(0);
    klingon.id = "tlh".to_owned();

    assert!(AppleSpeech.listener(klingon, tell).await.is_err());
}

/// A session cut short while it hears: Swift still ends it, and frees what it was given.
#[tokio::test]
async fn a_transcriber_let_go_early_still_ends() {
    skip_unless_heard!(ENGLISH);
    let (transcriber, mut told) = bridge::Transcriber::open(ENGLISH.language);
    transcriber.push(&[0; 1600]);

    drop(transcriber);

    while told.recv().await.is_some() {}
}
