use std::io;
use std::sync::Arc;

use tokio::sync::mpsc;
use tokio::task::JoinHandle;

use super::board::Board;
use crate::pictures::{ComingPictures, HeldPictures};
use crate::pointing::Projects;
use crate::recording::{RecordingEvent, RecordingFile};

/// What goes in the file of a recording, in this order.
#[expect(
    clippy::large_enum_variant,
    reason = "most notes are events: boxing them would cost more than the room it saves"
)]
pub(super) enum Note {
    Event(RecordingEvent),
    Pictures(HeldPictures),
}

/// Returns once `notes` has ended. A disk that refuses one stops the recording.
pub(super) async fn write_notes(
    mut notes: mpsc::UnboundedReceiver<Note>,
    mut file: RecordingFile,
    board: Arc<Board>,
) -> io::Result<()> {
    let mut projects = Projects::default();
    while let Some(note) = notes.recv().await {
        if let Err(error) = write(note, &mut file, &mut projects).await {
            board.request_stop();
            return Err(error);
        }
        board.show_lines_written(file.lines());
    }
    if let Err(error) = file.close().await {
        // No word is lost: an empty recording stays in the list for a week.
        tracing::warn!(%error, "a recording without a word is not deleted");
    }
    Ok(())
}

async fn write(note: Note, file: &mut RecordingFile, projects: &mut Projects) -> io::Result<()> {
    match note {
        Note::Event(mut event) => {
            add_projects(&mut event, projects).await;
            file.add(&event).await
        }
        Note::Pictures(held) => write_pictures(held, file).await,
    }
}

async fn write_pictures(held: HeldPictures, file: &mut RecordingFile) -> io::Result<()> {
    match held.pictures {
        ComingPictures::Pointed(pictures) => match taken(pictures).await {
            Some(pictures) => file.add_pictures(pictures, held.moment).await,
            None => Ok(()),
        },
        ComingPictures::AfterClick { at_ms, window } => match taken(window).await {
            Some(window) => file.add_after_click(&window, held.moment, at_ms).await,
            None => Ok(()),
        },
    }
}

async fn taken<T: Send>(pictures: JoinHandle<Option<T>>) -> Option<T> {
    pictures.await.unwrap_or_else(|crash| {
        tracing::error!(%crash, "taking the pictures crashed");
        None
    })
}

async fn add_projects(event: &mut RecordingEvent, projects: &mut Projects) {
    let (place, code) = match event {
        RecordingEvent::Focused { place, .. } => (place, None),
        RecordingEvent::Pointed(moment) => (&mut moment.place, None),
        RecordingEvent::Selected(selection) => {
            let code = selection.code.as_ref().map(|code| code.file.as_str());
            (&mut selection.place, code)
        }
        _ => return,
    };
    projects.add_to(place, code).await;
}
