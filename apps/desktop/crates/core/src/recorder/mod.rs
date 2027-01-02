//! Starts and stops recordings, one at a time.

mod active;
mod asker;
mod board;
mod preparation;
mod record;
mod state;
#[cfg(test)]
mod tests;
mod writing;

use std::fmt;
use std::sync::Arc;

use tokio::runtime::Handle;
use tokio::sync::watch;

pub use state::{RecorderProblem, RecorderState};

use self::asker::Asker;
use self::board::Board;
use self::preparation::prepare;
use self::record::record;
use crate::captions::Captions;
use crate::pointing::Outline;
use crate::recording::RecordingsFolder;
use crate::senses::Senses;
use crate::speech::voxtral::Mistral;
use crate::speech::{HearingSetup, SystemSpeech};

/// What a recorder hears, sees and writes with.
pub struct RecorderParts {
    pub senses: Arc<dyn Senses>,
    pub system_speech: Arc<dyn SystemSpeech>,
    pub folder: RecordingsFolder,
    pub mistral: Mistral,
}

impl fmt::Debug for RecorderParts {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("RecorderParts")
            .field("folder", &self.folder)
            .field("mistral", &self.mistral)
            .finish_non_exhaustive()
    }
}

/// Starts and stops recordings, one at a time. Its clones are the same one.
#[derive(Clone, Debug)]
pub struct Recorder {
    parts: Arc<RecorderParts>,
    board: Arc<Board>,
    asker: Asker,
    runtime: Handle,
}

impl Recorder {
    /// Call it in the tokio runtime that will run the recordings. Every other method can then be
    /// called from any thread.
    #[must_use]
    pub fn new(parts: RecorderParts) -> Self {
        Self {
            asker: Asker::new(Arc::clone(&parts.senses)),
            parts: Arc::new(parts),
            board: Arc::new(Board::default()),
            runtime: Handle::current(),
        }
    }

    #[must_use]
    pub fn state(&self) -> watch::Receiver<RecorderState> {
        self.board.state()
    }

    /// Where to draw the outline of what is pointed at.
    #[must_use]
    pub fn pointed(&self) -> watch::Receiver<Option<Outline>> {
        self.board.pointed()
    }

    #[must_use]
    pub fn captions(&self) -> watch::Receiver<Captions> {
        self.board.captions()
    }

    /// The root mean square of the voice being recorded, from 0 to 1.
    #[must_use]
    pub fn voice_level(&self) -> watch::Receiver<f32> {
        self.board.voice_level()
    }

    /// Nothing while a recording is under way. `continues` is the conversation it goes on with, by the
    /// id of its first recording.
    pub fn start(&self, setup: HearingSetup, continues: Option<String>) {
        if !self.board.begin_preparing() {
            return;
        }
        let recorder = self.clone();
        let recording = self
            .runtime
            .spawn(async move { recorder.record(setup, continues).await });
        let board = Arc::clone(&self.board);
        self.runtime.spawn(async move {
            let ended = recording.await.unwrap_or_else(|crash| {
                tracing::error!(%crash, "the recording crashed");
                Err(RecorderProblem::Speech)
            });
            board.end(ended.err());
        });
    }

    /// The last words are still written after it. While it prepares, nothing is recorded.
    pub fn stop(&self) {
        self.board.request_stop();
    }

    /// Once what caused it is fixed.
    pub fn forget_problem(&self) {
        self.board.forget_problem();
    }

    /// Whether words would be lost by quitting now.
    #[must_use]
    pub fn is_writing(&self) -> bool {
        self.board.is_writing()
    }

    /// Stops, and returns once the last words are on the disk.
    pub async fn finish_writing(&self) {
        self.stop();
        let mut state = self.state();
        // It only fails once the recorder is gone, and `self` holds it.
        let _ = state.wait_for(|state| !state.is_writing()).await;
    }

    async fn record(
        &self,
        setup: HearingSetup,
        continues: Option<String>,
    ) -> Result<(), RecorderProblem> {
        let prepared = tokio::select! {
            biased;
            () = self.board.stop_requested() => return Ok(()),
            prepared = prepare(setup, &self.parts, &self.board) => prepared?,
        };
        record(self, prepared, continues).await
    }
}
