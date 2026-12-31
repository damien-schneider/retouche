use futures_util::future::BoxFuture;
use tokio::sync::mpsc;

use crate::recording::Utterance;
use crate::senses::MicrophoneMissing;

/// The one format heard in, on every system and by every transcriber: 16-bit mono.
pub const SAMPLE_RATE: u32 = 16_000;

/// A tenth of a second or so of the microphone, one right after the other.
#[derive(Clone, Debug, PartialEq)]
pub struct AudioPiece {
    pub samples: Vec<i16>,
    /// The root mean square of the voice, from 0 to 1.
    pub level: f32,
}

impl AudioPiece {
    #[must_use]
    pub const fn ms(&self) -> u64 {
        ms_of(self.samples.len() as u64)
    }
}

/// How long this many samples last.
pub(super) const fn ms_of(samples: u64) -> u64 {
    (samples * 1000 + SAMPLE_RATE as u64 / 2) / SAMPLE_RATE as u64
}

pub type AudioPieces = mpsc::UnboundedReceiver<Result<AudioPiece, MicrophoneMissing>>;

#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Heard {
    /// The words so far. Later ones can correct them.
    Speaking(String),
    Said(Utterance),
    /// What was being heard came to no words.
    Quiet,
}

/// Turns audio into timed words.
pub trait Listener: Send {
    /// Ends once `audio` has, with every word of it told. Times count from the first sample.
    fn listen(
        self: Box<Self>,
        audio: AudioPieces,
        tell: mpsc::UnboundedSender<Heard>,
    ) -> BoxFuture<'static, Result<(), ListenError>>;
}

#[derive(Clone, Debug, Eq, PartialEq, thiserror::Error)]
pub enum ListenError {
    #[error(transparent)]
    Microphone(#[from] MicrophoneMissing),
    #[error("Mistral refused the key")]
    KeyRefused,
    #[error("Mistral can't be reached")]
    Unreachable,
    /// The transcriber ended it, for the reason it gives.
    #[error("the transcriber stopped: {0}")]
    Stopped(String),
    #[error("the system's transcriber failed: {0}")]
    System(String),
}
