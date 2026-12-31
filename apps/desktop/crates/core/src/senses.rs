use std::fmt;

use tokio::sync::mpsc;

use crate::geometry::Rect;
use crate::pictures::ScreenPictures;
use crate::pointing::Sighting;
use crate::recording::Place;
use crate::selecting::{CopiedText, MouseRelease, SelectedText};
use crate::speech::AudioPiece;

/// What a recording hears and sees. Each system brings its own, and the tests a voice and a screen
/// of theirs.
///
/// An app can take a while to answer: everything here may block, so it is never called on a thread
/// that must stay free.
pub trait Senses: Send + Sync + 'static {
    /// Opens the microphone, and starts telling the clicks made in every other app.
    fn open(&self) -> Result<OpenSenses, MicrophoneMissing>;
    /// Where the person works: the app in front, Retouche aside.
    fn in_front(&self) -> Option<InFront>;
    /// What a copy finds selected, for an app that hides it. The clipboard is left as it was.
    fn copied(&self) -> Option<CopiedText>;
    /// Whether the person copied something since the last call, or since the microphone opened.
    /// Nothing of it is read.
    fn has_new_copy(&self) -> bool;
    /// `None` when it holds no text, or a secret.
    fn clipboard(&self) -> Option<CopiedText>;
    fn under_pointer(&self) -> Option<Sighting>;
    /// `element` is where to read the colors. `None` when the system refuses, or when the window is
    /// off every display.
    fn pictures(&self, window: Rect, element: Option<Rect>) -> Option<ScreenPictures>;
    /// The window alone, as a JPEG file. `None` as above.
    fn window_picture(&self, window: Rect) -> Option<Vec<u8>>;
}

/// The app that has the keyboard.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct InFront {
    pub place: Place,
    pub selected: SelectedText,
}

pub struct OpenSenses {
    /// Without a gap from the instant `open` returned: silence fills what the microphone missed.
    pub audio: mpsc::UnboundedReceiver<Result<AudioPiece, MicrophoneMissing>>,
    pub clicks: mpsc::UnboundedReceiver<()>,
    pub releases: mpsc::UnboundedReceiver<MouseRelease>,
    /// Ends `audio`, `clicks` and `releases`. What came before is still there to read.
    pub close: Box<dyn FnOnce() + Send>,
}

impl fmt::Debug for OpenSenses {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.debug_struct("OpenSenses").finish_non_exhaustive()
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, thiserror::Error)]
#[error("no microphone to hear with")]
pub struct MicrophoneMissing;
