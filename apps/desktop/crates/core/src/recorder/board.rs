use tokio::sync::watch;

use super::{RecorderProblem, RecorderState};
use crate::captions::Captions;
use crate::pointing::Outline;
use crate::speech::Heard;

/// What the rest of the app sees of the recorder.
#[derive(Debug)]
pub(super) struct Board {
    state: watch::Sender<RecorderState>,
    pointed: watch::Sender<Option<Outline>>,
    captions: watch::Sender<Captions>,
    voice_level: watch::Sender<f32>,
}

impl Default for Board {
    fn default() -> Self {
        Self {
            state: watch::Sender::new(RecorderState::Idle { problem: None }),
            pointed: watch::Sender::new(None),
            captions: watch::Sender::new(Captions::default()),
            voice_level: watch::Sender::new(0.0),
        }
    }
}

impl Board {
    pub(super) fn state(&self) -> watch::Receiver<RecorderState> {
        self.state.subscribe()
    }

    pub(super) fn pointed(&self) -> watch::Receiver<Option<Outline>> {
        self.pointed.subscribe()
    }

    pub(super) fn captions(&self) -> watch::Receiver<Captions> {
        self.captions.subscribe()
    }

    pub(super) fn voice_level(&self) -> watch::Receiver<f32> {
        self.voice_level.subscribe()
    }

    pub(super) fn is_writing(&self) -> bool {
        self.state.borrow().is_writing()
    }

    /// False when a recording is under way already.
    pub(super) fn begin_preparing(&self) -> bool {
        let next = RecorderState::Preparing { download: None };
        self.replace_state_if(next, |state| matches!(state, RecorderState::Idle { .. }))
    }

    pub(super) fn show_download(&self, download: Option<f64>) {
        let next = RecorderState::Preparing { download };
        self.replace_state_if(next, is_preparing);
    }

    /// Asked to stop meanwhile, it stays so.
    pub(super) fn begin_recording(&self, id: String) {
        let next = RecorderState::Recording {
            id,
            seconds: 0,
            lines_written: 0,
        };
        self.replace_state_if(next, is_preparing);
    }

    pub(super) fn request_stop(&self) {
        self.replace_state_if(RecorderState::Stopping, |state| {
            is_preparing(state) || matches!(state, RecorderState::Recording { .. })
        });
    }

    pub(super) fn is_stopping(&self) -> bool {
        matches!(*self.state.borrow(), RecorderState::Stopping)
    }

    pub(super) async fn stop_requested(&self) {
        // It only fails once the board is gone, and `self` holds it.
        let _ = self
            .state()
            .wait_for(|state| matches!(state, RecorderState::Stopping))
            .await;
    }

    pub(super) fn end(&self, problem: Option<RecorderProblem>) {
        self.pointed.send_replace(None);
        self.captions.send_replace(Captions::default());
        self.state.send_replace(RecorderState::Idle { problem });
    }

    pub(super) fn forget_problem(&self) {
        let next = RecorderState::Idle { problem: None };
        self.replace_state_if(next, |state| matches!(state, RecorderState::Idle { .. }));
    }

    pub(super) fn show_seconds(&self, now: u32) {
        self.state.send_if_modified(|state| match state {
            RecorderState::Recording { seconds, .. } => replace(seconds, now),
            _ => false,
        });
    }

    pub(super) fn show_lines_written(&self, written: u32) {
        self.state.send_if_modified(|state| match state {
            RecorderState::Recording { lines_written, .. } => replace(lines_written, written),
            _ => false,
        });
    }

    pub(super) fn show_pointed(&self, outline: Option<Outline>) {
        self.pointed
            .send_if_modified(|pointed| replace(pointed, outline));
    }

    pub(super) fn show_heard(&self, heard: &Heard) {
        self.captions.send_modify(|captions| captions.hear(heard));
    }

    pub(super) fn show_voice_level(&self, level: f32) {
        self.voice_level
            .send_if_modified(|shown| replace(shown, level));
    }

    pub(super) fn clear_captions(&self) {
        self.captions
            .send_if_modified(|captions| replace(captions, Captions::default()));
    }

    fn replace_state_if(&self, next: RecorderState, can: impl Fn(&RecorderState) -> bool) -> bool {
        self.state
            .send_if_modified(|state| can(state) && replace(state, next))
    }
}

const fn is_preparing(state: &RecorderState) -> bool {
    matches!(state, RecorderState::Preparing { .. })
}

/// True when it changed something.
fn replace<T: PartialEq>(shown: &mut T, next: T) -> bool {
    let is_new = *shown != next;
    *shown = next;
    is_new
}
