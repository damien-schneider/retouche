use std::io;

use retouche_core::recording::RecordingsFolder;
use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::{AppHandle, State};

use crate::retouche::Retouche;
use crate::settings::Theme;
use crate::{agent, pages, platform};

#[derive(Debug, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ListedRecording {
    id: String,
    /// In milliseconds since 1970.
    started_at: i64,
}

/// What the code that answers an agent needs, to read it as the agent does.
#[derive(Debug, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub(crate) struct WrittenRecording {
    /// Its `events.jsonl`.
    events: String,
    folder: String,
    /// Whether the app that writes it still runs.
    is_writer_alive: bool,
    /// What the agent runs.
    script: String,
}

/// The last one first.
#[tauri::command(async)]
pub(crate) fn list_recordings(
    retouche: State<'_, Retouche>,
) -> Result<Vec<ListedRecording>, String> {
    let ids = retouche.recordings.list().map_err(told)?;
    let listed = ids.into_iter().filter_map(|id| {
        let started_at = RecordingsFolder::started_at(&id)?.as_millisecond();
        Some(ListedRecording { id, started_at })
    });
    Ok(listed.collect())
}

/// `None` until something is written.
#[tauri::command(async)]
pub(crate) fn read_recording(
    app: AppHandle,
    retouche: State<'_, Retouche>,
    id: &str,
) -> Result<Option<WrittenRecording>, String> {
    let Some(events) = retouche.recordings.read_events(id).map_err(told)? else {
        return Ok(None);
    };
    let script = agent::script(&app).map_err(|error| error.to_string())?;
    Ok(Some(WrittenRecording {
        folder: retouche.recordings.path().join(id).display().to_string(),
        is_writer_alive: writer(&events).is_some_and(platform::is_alive),
        script: script.display().to_string(),
        events,
    }))
}

/// Tells which conversation is read, by the id of its first recording. `None` for a new one.
#[tauri::command]
pub(crate) fn open_conversation(retouche: State<'_, Retouche>, id: Option<String>) {
    retouche.open_conversation(id);
}

#[tauri::command(async)]
pub(crate) fn move_to_trash(retouche: State<'_, Retouche>, id: &str) -> Result<(), String> {
    retouche
        .recordings
        .move_to_trash(id)
        .map_err(|error| error.to_string())
}

/// How wide the list of recordings was left. `None` the first time.
#[tauri::command]
pub(crate) fn list_width(retouche: State<'_, Retouche>) -> Option<f64> {
    retouche.settings.get().list_width
}

/// Keeps the bar in the middle of what the list leaves. Hidden, the list has no width, and takes back
/// the one it had.
#[tauri::command]
pub(crate) fn fit_list(app: AppHandle, retouche: State<'_, Retouche>, width: f64) {
    platform::fit_list(&app, width);
    retouche.settings.change(|saved| {
        if !saved.is_list_hidden {
            saved.list_width = Some(width);
        }
    });
}

/// Of all the app, as the bottom of the list offers it.
#[tauri::command]
pub(crate) fn pick_theme(app: AppHandle, theme: Theme) {
    pages::pick_theme(&app, theme);
}

#[expect(clippy::needless_pass_by_value, reason = "map_err gives it away")]
fn told(error: io::Error) -> String {
    error.to_string()
}

/// The process its first line names.
fn writer(events: &str) -> Option<i32> {
    #[derive(Deserialize)]
    struct Started {
        pid: i32,
    }
    let started: Started = serde_json::from_str(events.lines().next()?).ok()?;
    Some(started.pid)
}

#[cfg(test)]
mod tests {
    use super::writer;

    #[test]
    fn the_first_line_says_who_writes() {
        let events = "{\"type\":\"started\",\"pid\":4242}\n{\"type\":\"ended\",\"atMs\":3}\n";
        assert_eq!(writer(events), Some(4242));
        assert_eq!(writer("{\"type\":\"star"), None);
        assert_eq!(writer(""), None);
    }
}
