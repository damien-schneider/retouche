use serde_json::{Value, json};
use tokio::sync::mpsc;
use tokio::task::JoinHandle;
use tokio::time::timeout;

use super::fake_mistral::{Ending, FakeMistral, PATIENCE, Reply, Script, answer_with};
use crate::recording::Utterance;
use crate::senses::MicrophoneMissing;
use crate::speech::voxtral::session::connect;
use crate::speech::voxtral::{VoxtralListener, VoxtralServer};
use crate::speech::{AudioPiece, Heard, ListenError, Listener, SpokenLanguages};

const PIECE_MS: u64 = 100;
/// The silence before each sentence, but for the lead that is sent with it.
const NOT_SENT_MS: u64 = 700;
const VOICE: f32 = 0.2;
const SILENCE: f32 = 0.0;

const BUTTON: [Reply; 5] = [
    reply(1200, " Make"),
    reply(1700, " this"),
    reply(2200, " but"),
    reply(2300, "ton"),
    reply(2300, "."),
];
const TITLE: [Reply; 1] = [reply(1200, " Et ce titre aussi.")];

const fn reply(after_ms: u64, text: &'static str) -> Reply {
    Reply { after_ms, text }
}

fn script(replies: &[Reply], ending: Ending) -> Script {
    Script {
        replies: replies.to_vec(),
        ending,
    }
}

/// Someone talking to a listener, no faster than the server hears: each word then has one time.
struct Talk {
    audio: mpsc::UnboundedSender<Result<AudioPiece, MicrophoneMissing>>,
    heard: mpsc::UnboundedReceiver<Heard>,
    listening: JoinHandle<Result<(), ListenError>>,
}

impl Talk {
    fn to(api: &str) -> Self {
        Self::speaking(&[], api)
    }

    fn speaking(codes: &[&str], api: &str) -> Self {
        let codes: Vec<String> = codes.iter().map(|&code| code.into()).collect();
        let server = VoxtralServer::mistral(api, "a-key", &SpokenLanguages::of(&codes)).unwrap();
        let (audio, pieces) = mpsc::unbounded_channel();
        let (tell, heard) = mpsc::unbounded_channel();
        let listening = tokio::spawn(Box::new(VoxtralListener::new(server)).listen(pieces, tell));
        Self {
            audio,
            heard,
            listening,
        }
    }

    fn send(&self, level: f32, ms: u64) {
        for _ in 0..ms / PIECE_MS {
            let samples = vec![0; 1600];
            // A listener that failed hears nothing more.
            let _ = self.audio.send(Ok(AudioPiece { samples, level }));
        }
    }

    /// A second of silence, then `ms` of voice.
    async fn start_sentence(&mut self, server: &FakeMistral, replies: &[Reply], ms: u64) {
        self.send(SILENCE, 1000);
        self.send(VOICE, PIECE_MS);
        self.follow(server, replies, 1000 + PIECE_MS).await;
        for sent_ms in (PIECE_MS..ms).step_by(100) {
            self.send(VOICE, PIECE_MS);
            self.follow(server, replies, 1000 + sent_ms + PIECE_MS)
                .await;
        }
    }

    async fn say(&mut self, server: &FakeMistral, replies: &[Reply]) -> Option<Heard> {
        self.start_sentence(server, replies, 2000).await;
        self.send(SILENCE, 1500);
        self.next_whole().await
    }

    /// As fast as it can: the words come at any time.
    async fn say_at_once(&mut self) -> Option<Heard> {
        self.send(SILENCE, 1000);
        self.send(VOICE, 2000);
        self.send(SILENCE, 1500);
        self.next_whole().await
    }

    /// Waits until the server has heard up to `at_ms` of the sentence, and its answers came.
    async fn follow(&mut self, server: &FakeMistral, replies: &[Reply], at_ms: u64) {
        let heard_ms = at_ms - NOT_SENT_MS;
        server
            .wait_for(|session| session.heard_ms >= heard_ms)
            .await;
        let is_new =
            |reply: &&Reply| reply.after_ms <= heard_ms && reply.after_ms + PIECE_MS > heard_ms;
        for _ in replies.iter().filter(is_new) {
            let heard = self.next().await;
            assert!(matches!(heard, Some(Heard::Speaking(_))), "{heard:?}");
        }
    }

    async fn next(&mut self) -> Option<Heard> {
        timeout(PATIENCE, self.heard.recv()).await.unwrap()
    }

    async fn next_whole(&mut self) -> Option<Heard> {
        loop {
            match self.next().await {
                Some(Heard::Speaking(_)) => {}
                whole => return whole,
            }
        }
    }

    async fn end(self) -> Result<(), ListenError> {
        drop(self.audio);
        timeout(PATIENCE, self.listening).await.unwrap().unwrap()
    }
}

fn words(heard: Option<Heard>) -> Vec<(String, u64)> {
    let Some(Heard::Said(Utterance { words, .. })) = heard else {
        panic!("{heard:?}");
    };
    words
        .into_iter()
        .map(|word| (word.text, word.at_ms))
        .collect()
}

fn text(heard: Option<Heard>) -> String {
    let words: Vec<_> = words(heard).into_iter().map(|(text, _)| text).collect();
    words.join(" ")
}

#[tokio::test]
async fn words_are_put_together_and_timed_from_when_the_voice_started() {
    let server = FakeMistral::start(0, vec![script(&BUTTON, Ending::Done)]).await;
    let mut talk = Talk::to(&server.api);
    let said = talk.say(&server, &BUTTON).await;
    let expected = [("Make", 1000), ("this", 1500), ("button.", 2000)];
    assert_eq!(
        words(said),
        expected.map(|(text, at)| (text.to_owned(), at))
    );
    assert_eq!(talk.end().await, Ok(()));
}

#[tokio::test]
async fn each_sentence_has_its_session_and_the_silence_between_them_is_not_sent() {
    let scripts = vec![script(&BUTTON, Ending::Done), script(&TITLE, Ending::Done)];
    let server = FakeMistral::start(0, scripts).await;
    let mut talk = Talk::to(&server.api);
    assert_eq!(text(talk.say(&server, &BUTTON).await), "Make this button.");
    talk.send(SILENCE, 4000);
    assert_eq!(text(talk.say_at_once().await), "Et ce titre aussi.");
    assert_eq!(talk.end().await, Ok(()));

    let sessions = server.sessions();
    assert_eq!(sessions.len(), 2);
    for session in sessions {
        assert!(session.heard_ms <= 3200, "{session:?}");
        assert_eq!(session.messages.first().unwrap(), "session.update");
        assert_eq!(session.messages.last().unwrap(), "input_audio.end");
    }
}

#[tokio::test]
async fn a_connection_that_drops_first_loses_no_word() {
    let server = FakeMistral::start(1, vec![script(&BUTTON, Ending::Done)]).await;
    let mut talk = Talk::to(&server.api);
    assert_eq!(text(talk.say_at_once().await), "Make this button.");
}

#[tokio::test]
async fn a_refused_key_ends_the_listening() {
    let mut talk = Talk::to(&answer_with("401 Unauthorized").await);
    assert_eq!(talk.say_at_once().await, None);
    assert_eq!(talk.end().await, Err(ListenError::KeyRefused));
}

#[tokio::test]
async fn an_error_of_the_server_gives_its_reason_and_keeps_the_words_before_it() {
    let failing = script(&BUTTON, Ending::Error("Too many requests"));
    let server = FakeMistral::start(0, vec![failing]).await;
    let mut talk = Talk::to(&server.api);
    assert_eq!(text(talk.say(&server, &BUTTON).await), "Make this button.");
    let reason = "Too many requests".to_owned();
    assert_eq!(talk.end().await, Err(ListenError::Stopped(reason)));
}

#[tokio::test]
async fn a_microphone_that_fails_in_a_sentence_keeps_what_was_said() {
    let server = FakeMistral::start(0, vec![script(&BUTTON, Ending::Done)]).await;
    let mut talk = Talk::to(&server.api);
    talk.start_sentence(&server, &BUTTON, 2000).await;
    talk.audio.send(Err(MicrophoneMissing)).unwrap();
    assert_eq!(text(talk.next_whole().await), "Make this button.");
    let missing = ListenError::Microphone(MicrophoneMissing);
    assert_eq!(talk.end().await, Err(missing));
}

#[tokio::test]
async fn a_server_that_never_ends_is_given_up_with_the_words_it_gave() {
    let server = FakeMistral::start(0, vec![script(&BUTTON, Ending::Silence)]).await;
    let mut talk = Talk::to(&server.api);
    talk.start_sentence(&server, &BUTTON, 2000).await;
    talk.send(SILENCE, 1500);
    let is_ended = |kind: &String| kind == "input_audio.end";
    server
        .wait_for(|session| session.messages.last().is_some_and(is_ended))
        .await;
    tokio::time::pause();
    let words = loop {
        match talk.heard.recv().await {
            Some(Heard::Speaking(_)) => {}
            whole => break whole,
        }
    };
    assert_eq!(text(words), "Make this button.");
    assert_eq!(talk.listening.await.unwrap(), Err(ListenError::Unreachable));
}

#[tokio::test]
async fn an_encrypted_connection_that_breaks_is_unreachable() {
    let server = FakeMistral::start(1, vec![]).await;
    let encrypted = server.api.replace("http", "https");
    let server = VoxtralServer::mistral(&encrypted, "a-key", &SpokenLanguages::default()).unwrap();
    let connected = connect(&server).await;
    assert_eq!(connected.err(), Some(ListenError::Unreachable));
}

#[tokio::test]
async fn mistral_only_expects_the_languages_the_person_speaks() {
    for (codes, one, several) in [
        (vec![], Value::Null, Value::Null),
        (vec!["fr"], json!("fr"), Value::Null),
        (vec!["fr", "en"], Value::Null, json!(["en", "fr"])),
    ] {
        let server = FakeMistral::start(0, vec![script(&BUTTON, Ending::Done)]).await;
        let mut talk = Talk::speaking(&codes, &server.api);
        talk.say_at_once().await;
        let settings = &server.sessions()[0].settings;
        assert_eq!(settings["language"], one);
        assert_eq!(settings["languages"], several);
        assert_eq!(settings["target_streaming_delay_ms"], 480);
    }
}
