use std::io;
use std::sync::Arc;

use tokio::sync::mpsc;
use tokio::task::{JoinError, JoinHandle};

use super::active::ActiveRecording;
use super::asker::{Copy, Focus, Look, run_blocking};
use super::board::Board;
use super::preparation::{Prepared, problem_of};
use super::writing::write_notes;
use super::{Recorder, RecorderProblem};
use crate::pointing::Sighting;
use crate::recording::RecordingEvent;
use crate::speech::{AudioPieces, Heard, ListenError};

type Close = Box<dyn FnOnce() + Send>;
type Listening = JoinHandle<Result<(), ListenError>>;

/// What comes in while a recording lasts.
struct Sources {
    heard: mpsc::UnboundedReceiver<Heard>,
    clicks: mpsc::UnboundedReceiver<()>,
    copies: mpsc::UnboundedReceiver<Look<Copy>>,
    focus: mpsc::Receiver<Look<Option<Focus>>>,
    pointer: mpsc::Receiver<Look<Option<Sighting>>>,
}

/// Returns once stopped and written whole.
pub(super) async fn record(
    recorder: &Recorder,
    prepared: Prepared,
    continues: Option<String>,
) -> Result<(), RecorderProblem> {
    let Recorder { asker, board, .. } = recorder;
    let opened = asker.open().await;
    let (senses, clock) = opened.map_err(|_| RecorderProblem::Microphone)?;
    if board.is_stopping() {
        run_blocking(senses.close).await;
        return Ok(());
    }
    let folder = &recorder.parts.folder;
    let (id, file) = match folder.make_recording(clock.started_at()).await {
        Ok(made) => made,
        Err(error) => {
            run_blocking(senses.close).await;
            return Err(disk_problem(&error));
        }
    };
    board.begin_recording(id);

    let (notes, to_write) = mpsc::unbounded_channel();
    let writing = tokio::spawn(write_notes(to_write, file, Arc::clone(board)));
    let mut recording = ActiveRecording::begin(asker.clone(), Arc::clone(board), clock, notes);
    recording.note(RecordingEvent::started(
        clock.started_at(),
        continues,
        prepared.language,
        std::process::id(),
    ));
    let (tell, heard) = mpsc::unbounded_channel();
    let audio = with_level_shown(senses.audio, Arc::clone(board));
    let listening = tokio::spawn(prepared.listener.listen(audio, tell));
    let sources = Sources {
        heard,
        clicks: senses.clicks,
        copies: asker.watch_selecting(senses.releases, clock),
        focus: asker.watch_focus(clock),
        pointer: asker.watch_pointer(clock),
    };

    let listened = follow(recording, sources, listening, (board, senses.close)).await;
    check_written(writing.await)?;
    listened.map_err(|error| problem_of(error, prepared.local_model.as_ref()))
}

/// The same pieces, each telling how loud the voice is on its way to the listener.
fn with_level_shown(mut audio: AudioPieces, board: Arc<Board>) -> AudioPieces {
    let (pass_on, passed_on) = mpsc::unbounded_channel();
    tokio::spawn(async move {
        while let Some(piece) = audio.recv().await {
            if let Ok(piece) = &piece {
                board.show_voice_level(piece.level);
            }
            if pass_on.send(piece).is_err() {
                break;
            }
        }
        board.show_voice_level(0.0);
    });
    passed_on
}

/// Until the listener has turned the last words into text.
async fn follow(
    mut recording: ActiveRecording,
    mut sources: Sources,
    mut listening: Listening,
    (board, close): (&Board, Close),
) -> Result<(), ListenError> {
    let mut close = Some(close);
    let listened = loop {
        tokio::select! {
            biased;
            Some(close) = close_requested(board, &mut close) => { run_blocking(close).await; }
            listened = &mut listening => break listened,
            Some(heard) = sources.heard.recv() => recording.hear(heard),
            Some(()) = sources.clicks.recv() => recording.click(),
            Some(copy) = sources.copies.recv() => recording.see_copy(copy),
            Some(look) = sources.focus.recv() => recording.see_focus(look),
            Some(look) = sources.pointer.recv() => recording.see_pointer(look),
        }
    };
    // A recording that ended by itself still has the senses open.
    board.request_stop();
    if let Some(close) = close {
        run_blocking(close).await;
    }
    read_the_rest(&mut recording, &mut sources).await;
    recording.end();
    listened.unwrap_or_else(|crash| Err(ListenError::System(crash.to_string())))
}

/// `None` when the senses are closed already.
async fn close_requested(board: &Board, close: &mut Option<Close>) -> Option<Close> {
    if close.is_some() {
        board.stop_requested().await;
    }
    close.take()
}

/// What was told before the senses closed, however late it is read.
async fn read_the_rest(recording: &mut ActiveRecording, sources: &mut Sources) {
    while let Ok(heard) = sources.heard.try_recv() {
        recording.hear(heard);
    }
    while sources.clicks.try_recv().is_ok() {
        recording.click();
    }
    while let Some(copy) = sources.copies.recv().await {
        recording.see_copy(copy);
    }
}

fn check_written(written: Result<io::Result<()>, JoinError>) -> Result<(), RecorderProblem> {
    match written {
        Ok(Ok(())) => Ok(()),
        Ok(Err(error)) => Err(disk_problem(&error)),
        Err(crash) => Err(disk_problem(&crash.into())),
    }
}

fn disk_problem(error: &io::Error) -> RecorderProblem {
    tracing::error!(%error, "the recording can't be written");
    RecorderProblem::Disk
}
