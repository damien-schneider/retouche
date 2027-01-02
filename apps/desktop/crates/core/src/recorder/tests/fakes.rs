use std::sync::{Arc, Condvar, Mutex};
use std::time::Duration;

use futures_util::FutureExt;
use futures_util::future::BoxFuture;
use serde_json::Value;
use tempfile::{TempDir, tempdir};
use tokio::sync::{mpsc, watch};
use tokio::time::sleep;

use crate::geometry::{Point, Rect};
use crate::pictures::ScreenPictures;
use crate::pointing::Sighting;
use crate::recorder::{Recorder, RecorderParts, RecorderProblem, RecorderState};
use crate::recording::{
    Place, PointedApp, PointedElement, PointedPage, RecordingsFolder, Utterance, Word,
};
use crate::selecting::{CopiedText, MouseRelease, SelectedText};
use crate::senses::{InFront, MicrophoneMissing, OpenSenses, Senses};
use crate::speech::voxtral::{KeyStore, Mistral, NotStored};
use crate::speech::{
    AudioPiece, AudioPieces, Heard, Hearing, HearingSetup, LanguageNotInstalled, ListenError,
    Listener, SpeechLanguage, SpokenLanguages, SystemSpeech,
};

/// A screen and a mouse a test holds.
#[derive(Default)]
pub(super) struct FakeSenses {
    pub(super) has_no_microphone: bool,
    pub(super) crashes: bool,
    pub(super) under_pointer: Mutex<Option<Sighting>>,
    /// Held shut, the pictures take as long as the test wants.
    pub(super) camera: Gate,
    /// Held shut, the microphone never finishes to open.
    pub(super) microphone: Gate,
    pub(super) mouse: Mutex<Option<Mouse>>,
    pub(super) voice: Mutex<Option<mpsc::UnboundedSender<Result<AudioPiece, MicrophoneMissing>>>>,
    /// Copied by hand, and not told yet.
    pub(super) new_copy: Mutex<Option<String>>,
}

pub(super) struct Mouse {
    click: mpsc::UnboundedSender<()>,
    release: mpsc::UnboundedSender<MouseRelease>,
}

#[derive(Default)]
pub(super) struct Gate {
    is_shut: Mutex<bool>,
    opened: Condvar,
}

impl Gate {
    pub(super) fn shut(&self) {
        *self.is_shut.lock().unwrap() = true;
    }

    pub(super) fn open(&self) {
        *self.is_shut.lock().unwrap() = false;
        self.opened.notify_all();
    }

    fn pass(&self) {
        let is_shut = self.is_shut.lock().unwrap();
        drop(self.opened.wait_while(is_shut, |is_shut| *is_shut).unwrap());
    }
}

impl FakeSenses {
    pub(super) fn point_at(&self, sighting: Sighting) {
        *self.under_pointer.lock().unwrap() = Some(sighting);
    }

    pub(super) fn copy(&self, text: &str) {
        *self.new_copy.lock().unwrap() = Some(text.into());
    }

    pub(super) fn speak(&self, level: f32) {
        let piece = AudioPiece {
            samples: vec![7; 1600],
            level,
        };
        let voice = self.voice.lock().unwrap();
        voice.as_ref().unwrap().send(Ok(piece)).unwrap();
    }

    pub(super) fn click(&self) {
        let mouse = self.mouse.lock().unwrap();
        mouse.as_ref().unwrap().click.send(()).unwrap();
    }

    pub(super) fn let_go_after(&self, travel: f64) {
        let release = MouseRelease {
            travel,
            click_count: 1,
            is_extending: false,
            has_moved_window: false,
        };
        let mouse = self.mouse.lock().unwrap();
        mouse.as_ref().unwrap().release.send(release).unwrap();
    }
}

/// The senses as the recorder holds them, shared with the test.
struct Shared(Arc<FakeSenses>);

impl Senses for Shared {
    fn open(&self) -> Result<OpenSenses, MicrophoneMissing> {
        if self.0.has_no_microphone {
            return Err(MicrophoneMissing);
        }
        self.0.microphone.pass();
        let (voice, audio) = mpsc::unbounded_channel();
        let (click, clicks) = mpsc::unbounded_channel();
        let (release, releases) = mpsc::unbounded_channel();
        *self.0.mouse.lock().unwrap() = Some(Mouse { click, release });
        *self.0.voice.lock().unwrap() = Some(voice);
        let senses = Arc::clone(&self.0);
        Ok(OpenSenses {
            audio,
            clicks,
            releases,
            close: Box::new(move || {
                senses.voice.lock().unwrap().take();
                senses.mouse.lock().unwrap().take();
            }),
        })
    }

    fn in_front(&self) -> Option<InFront> {
        assert!(!self.0.crashes, "the focus crashes");
        Some(InFront {
            place: place("Zed", None),
            selected: SelectedText::Hidden,
        })
    }

    fn copied(&self) -> Option<CopiedText> {
        let text = "const total = 0;".into();
        Some(CopiedText { text, code: None })
    }

    fn has_new_copy(&self) -> bool {
        self.0.new_copy.lock().unwrap().is_some()
    }

    fn clipboard(&self) -> Option<CopiedText> {
        let text = self.0.new_copy.lock().unwrap().take()?;
        Some(CopiedText { text, code: None })
    }

    fn under_pointer(&self) -> Option<Sighting> {
        assert!(!self.0.crashes, "the look crashes");
        self.0.under_pointer.lock().unwrap().clone()
    }

    fn pictures(&self, window: Rect, element: Option<Rect>) -> Option<ScreenPictures> {
        self.0.camera.pass();
        Some(ScreenPictures {
            window: vec![1],
            window_frame: window,
            screen: Some(vec![2]),
            colors: element.map(|_| "#ff6900".into()).into_iter().collect(),
        })
    }

    fn window_picture(&self, _window: Rect) -> Option<Vec<u8>> {
        Some(vec![3])
    }
}

fn place(app: &str, page: Option<&str>) -> Place {
    Place {
        app: PointedApp {
            name: app.into(),
            ..PointedApp::default()
        },
        page: page.map(|url| PointedPage {
            folder: None,
            title: None,
            url: url.into(),
        }),
        ..Place::default()
    }
}

pub(super) fn sighting(label: &str, visit: u64) -> Sighting {
    Sighting {
        visit,
        pointer: Point { x: 0, y: 0 },
        place: place("Dia", Some("https://shop.test/")),
        window_frame: Rect::default(),
        element: PointedElement {
            label: label.into(),
            role: "button".into(),
            ..PointedElement::default()
        },
        inside: vec![],
    }
}

/// What a listener hears, each at its time, and how it ends.
#[derive(Clone)]
pub(super) struct Speech {
    pub(super) heard: Vec<(u64, Heard)>,
    /// Told once the audio has ended.
    pub(super) last_words: Option<Heard>,
    pub(super) ends: Result<(), ListenError>,
}

impl Speech {
    /// A recording without a word is not kept.
    pub(super) fn one_word() -> Self {
        Self {
            heard: vec![(50, said("bon", 10))],
            ..Self::default()
        }
    }
}

impl Default for Speech {
    fn default() -> Self {
        Self {
            heard: vec![],
            last_words: None,
            ends: Ok(()),
        }
    }
}

impl Listener for Speech {
    fn listen(
        self: Box<Self>,
        mut audio: AudioPieces,
        tell: mpsc::UnboundedSender<Heard>,
    ) -> BoxFuture<'static, Result<(), ListenError>> {
        async move {
            let mut now_ms = 0;
            for (at_ms, heard) in self.heard {
                sleep(Duration::from_millis(at_ms - now_ms)).await;
                now_ms = at_ms;
                let _ = tell.send(heard);
            }
            if self.ends.is_ok() {
                while audio.recv().await.is_some() {}
            }
            if let Some(heard) = self.last_words {
                let _ = tell.send(heard);
            }
            self.ends
        }
        .boxed()
    }
}

pub(super) fn said(text: &str, at_ms: u64) -> Heard {
    let word = |text: &str| Word {
        at_ms,
        text: text.into(),
    };
    Heard::Said(Utterance {
        start_ms: at_ms,
        end_ms: at_ms,
        words: text.split(' ').map(word).collect(),
    })
}

/// `None` is a language that can't be installed.
struct FakeSpeech(Option<Speech>);

impl SystemSpeech for FakeSpeech {
    fn languages(&self) -> BoxFuture<'_, Vec<SpeechLanguage>> {
        async { vec![] }.boxed()
    }

    fn preferred(&self, _last_picked: Option<String>) -> BoxFuture<'_, Option<SpeechLanguage>> {
        async { None }.boxed()
    }

    fn listener(
        &self,
        _language: SpeechLanguage,
        downloaded: watch::Sender<Option<f64>>,
    ) -> BoxFuture<'_, Result<Box<dyn Listener>, LanguageNotInstalled>> {
        async move {
            downloaded.send_replace(Some(0.5));
            sleep(Duration::from_millis(100)).await;
            let missing = || LanguageNotInstalled("no network".into());
            let speech = self.0.clone().ok_or_else(missing)?;
            Ok(Box::new(speech) as Box<dyn Listener>)
        }
        .boxed()
    }
}

#[derive(Debug)]
struct NoKey;

impl KeyStore for NoKey {
    fn is_saved(&self) -> bool {
        false
    }

    fn read(&self) -> Result<String, NotStored> {
        Err(keyring::Error::NoEntry.into())
    }

    fn save(&self, _key: &str) -> Result<(), NotStored> {
        Ok(())
    }

    fn forget(&self) -> Result<(), NotStored> {
        Ok(())
    }
}

/// A recorder on a screen and with a voice of the test.
pub(super) struct Scene {
    pub(super) recorder: Recorder,
    pub(super) senses: Arc<FakeSenses>,
    pub(super) folder: TempDir,
}

impl Scene {
    pub(super) fn new(senses: FakeSenses, speech: Option<Speech>) -> Self {
        let folder = tempdir().unwrap();
        let senses = Arc::new(senses);
        let recorder = Recorder::new(RecorderParts {
            senses: Arc::new(Shared(Arc::clone(&senses))),
            system_speech: Arc::new(FakeSpeech(speech)),
            folder: RecordingsFolder::at(folder.path().join("screen")),
            mistral: Mistral::at("http://127.0.0.1:1", NoKey),
        });
        Self {
            recorder,
            senses,
            folder,
        }
    }

    pub(super) fn hearing(speech: Speech) -> Self {
        Self::new(FakeSenses::default(), Some(speech))
    }

    /// Returns once it records.
    pub(super) async fn start(&self) {
        self.recorder.start(french(), None);
        self.wait_for(|state| matches!(state, RecorderState::Recording { .. }))
            .await;
    }

    pub(super) async fn wait_for(&self, is_there: impl Fn(&RecorderState) -> bool + Send + Sync) {
        let mut state = self.recorder.state();
        state.wait_for(is_there).await.unwrap();
    }

    /// Returns once it is idle, with the problem it ended on.
    pub(super) async fn problem(&self) -> Option<RecorderProblem> {
        self.wait_for(|state| matches!(state, RecorderState::Idle { .. }))
            .await;
        let RecorderState::Idle { problem } = self.recorder.state().borrow().clone() else {
            panic!("it left again");
        };
        problem
    }

    /// The events written, as whoever reads the file finds them.
    pub(super) fn written(&self) -> Vec<Value> {
        let folder = RecordingsFolder::at(self.folder.path().join("screen"));
        let name = folder.list().unwrap().remove(0);
        let events = folder.read_events(&name).unwrap().unwrap();
        events
            .lines()
            .map(|line| serde_json::from_str(line).unwrap())
            .collect()
    }

    pub(super) fn recordings(&self) -> usize {
        let folder = RecordingsFolder::at(self.folder.path().join("screen"));
        folder.list().unwrap().len()
    }

    pub(super) fn written_types(&self) -> Vec<String> {
        let kind = |event: &Value| event["type"].as_str().unwrap().to_owned();
        self.written().iter().map(kind).collect()
    }
}

pub(super) fn french() -> HearingSetup {
    hearing_with(Hearing::System(SpeechLanguage {
        id: "fr-FR".into(),
        name: "Français (France)".into(),
        short_name: "Français".into(),
    }))
}

pub(super) fn hearing_with(hearing: Hearing) -> HearingSetup {
    HearingSetup {
        hearing,
        spoken: SpokenLanguages::default(),
    }
}

pub(super) async fn pass(ms: u64) {
    sleep(Duration::from_millis(ms)).await;
}
