use std::fs::{self, DirEntry};
use std::io;
use std::path::{Component, Path, PathBuf};
use std::time::{Duration, SystemTime};

use jiff::Timestamp;
use jiff::civil::DateTime;
use jiff::tz::TimeZone;

use super::RecordingFile;
use super::file::EVENTS_FILE;
use crate::folders::retouche_folder;

const KEPT_FOR: Duration = Duration::from_hours(7 * 24);
/// A recording stops by itself long before, when nobody talks.
const SURELY_OVER_AFTER: Duration = Duration::from_hours(1);
/// In a line of `RecordingEvent::Said`. What is read on screen has its quotes escaped.
const SAID: &str = r#""type":"said""#;
/// Names sort by date: `retouche look` takes the last one.
const NAME_FORMAT: &str = "%Y%m%d-%H%M%S%3f";

/// Where recordings are kept, one folder each, readable by the person only.
#[derive(Clone, Debug)]
pub struct RecordingsFolder {
    path: PathBuf,
}

impl Default for RecordingsFolder {
    /// Where `recordingsFolder` in
    /// `packages/retouche/src/server/screen/recording/recording-files.ts` looks for them.
    fn default() -> Self {
        Self::at(retouche_folder().join("screen"))
    }
}

impl RecordingsFolder {
    pub fn at(path: impl Into<PathBuf>) -> Self {
        Self { path: path.into() }
    }

    #[must_use]
    pub fn path(&self) -> &Path {
        &self.path
    }

    /// The names of the recordings, the last one first.
    pub fn list(&self) -> io::Result<Vec<String>> {
        let mut names = Vec::new();
        for recording in self.entries()? {
            if let Ok(name) = recording.file_name().into_string()
                && Self::started_at(&name).is_some()
            {
                names.push(name);
            }
        }
        names.sort_unstable_by(|one, other| other.cmp(one));
        Ok(names)
    }

    /// When the recording of this name started. `None` for a name no recording has.
    #[must_use]
    pub fn started_at(name: &str) -> Option<Timestamp> {
        let started_at = DateTime::strptime(NAME_FORMAT, name)
            .ok()?
            .to_zoned_datetime(TimeZone::UTC)
            .ok()?
            .timestamp();
        // Parsing takes a number with fewer digits, which no recording is named with.
        (name_of(started_at) == name).then_some(started_at)
    }

    /// `None` until the recording is there.
    pub fn read_events(&self, id: &str) -> io::Result<Option<String>> {
        let Some(recording) = self.recording(id) else {
            return Ok(None);
        };
        match fs::read_to_string(recording.join(EVENTS_FILE)) {
            Ok(events) => Ok(Some(events)),
            Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
            Err(error) => Err(error),
        }
    }

    /// Where a picture of the recording is. `None` for a name that could lead out of its folder.
    #[must_use]
    pub fn picture(&self, id: &str, name: &str) -> Option<PathBuf> {
        let recording = self.recording(id)?;
        is_one_file_name(name).then(|| recording.join(name))
    }

    pub fn move_to_trash(&self, id: &str) -> Result<(), NotTrashed> {
        let recording = self.recording(id).ok_or(NotTrashed::NoSuchRecording)?;
        Ok(silent_trash().delete(recording)?)
    }

    /// Deletes the recordings nothing has written to for a week, and the ones left without a word, as
    /// when the app crashed.
    pub fn clean_up(&self) -> io::Result<()> {
        let now = SystemTime::now();
        for recording in self.entries()? {
            let is_hidden = recording.file_name().as_encoded_bytes().starts_with(b".");
            if !is_hidden && (is_old(&recording, now)? || is_silent(&recording, now)?) {
                delete(&recording)?;
            }
        }
        Ok(())
    }

    /// After the names of all the recordings there are, and before the ones to come.
    #[must_use]
    pub fn name_from_now_on() -> String {
        name_of(Timestamp::now())
    }

    pub async fn make_recording(
        &self,
        started_at: Timestamp,
    ) -> io::Result<(String, RecordingFile)> {
        let id = name_of(started_at);
        let file = RecordingFile::create(self.path.join(&id)).await?;
        Ok((id, file))
    }

    /// `None` for a name no recording has, so that none leads out of this folder.
    fn recording(&self, id: &str) -> Option<PathBuf> {
        Self::started_at(id).map(|_| self.path.join(id))
    }

    /// None before the first recording: the folder comes with it.
    fn entries(&self) -> io::Result<Vec<DirEntry>> {
        match fs::read_dir(&self.path) {
            Ok(entries) => entries.collect(),
            Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(Vec::new()),
            Err(error) => Err(error),
        }
    }
}

#[derive(Debug, thiserror::Error)]
pub enum NotTrashed {
    #[error("no recording has this name")]
    NoSuchRecording,
    #[error(transparent)]
    Refused(#[from] trash::Error),
}

fn name_of(started_at: Timestamp) -> String {
    started_at.strftime(NAME_FORMAT).to_string()
}

/// Windows takes a backslash as a separator and a colon as the start of a drive or a stream.
fn is_one_file_name(name: &str) -> bool {
    let mut parts = Path::new(name).components();
    let is_plain = matches!(parts.next(), Some(Component::Normal(first)) if first == name);
    is_plain && parts.next().is_none() && !name.contains(['\\', ':', '\0'])
}

/// Asking the Finder, which `trash` does on macOS by default, needs a permission of its own.
#[cfg(target_os = "macos")]
fn silent_trash() -> trash::TrashContext {
    use trash::macos::{DeleteMethod, TrashContextExtMacos};

    let mut trash = trash::TrashContext::new();
    trash.set_delete_method(DeleteMethod::NsFileManager);
    trash
}

#[cfg(not(target_os = "macos"))]
const fn silent_trash() -> trash::TrashContext {
    trash::TrashContext::new()
}

fn is_old(recording: &DirEntry, now: SystemTime) -> io::Result<bool> {
    let last_write = recording.metadata()?.modified()?;
    Ok(now
        .duration_since(last_write)
        .is_ok_and(|age| age > KEPT_FOR))
}

/// Never one under way, which another copy of the app can be writing.
fn is_silent(recording: &DirEntry, now: SystemTime) -> io::Result<bool> {
    let events = recording.path().join(EVENTS_FILE);
    let last_write = match fs::metadata(&events) {
        Ok(metadata) => metadata.modified()?,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(false),
        Err(error) => return Err(error),
    };
    let is_over = now
        .duration_since(last_write)
        .is_ok_and(|age| age > SURELY_OVER_AFTER);
    Ok(is_over && !fs::read_to_string(events)?.contains(SAID))
}

fn delete(recording: &DirEntry) -> io::Result<()> {
    if recording.file_type()?.is_dir() {
        fs::remove_dir_all(recording.path())
    } else {
        fs::remove_file(recording.path())
    }
}

#[cfg(test)]
mod tests {
    use jiff::ToSpan;

    use super::*;
    use crate::recording::{RecordingEvent, Utterance};

    const RECORDING: &str = "20261227-140000000";

    fn names_in(folder: &Path) -> Vec<String> {
        let entries = fs::read_dir(folder).unwrap();
        entries
            .map(|entry| entry.unwrap().file_name().into_string().unwrap())
            .collect()
    }

    /// Opening a folder to change its date is for unix only.
    #[cfg(unix)]
    #[test]
    fn deletes_a_recording_a_week_after_its_last_line_and_no_other() {
        let folder = tempfile::tempdir().unwrap();
        for (name, days) in [("old", 8), ("recent", 6)] {
            let recording = folder.path().join(name);
            fs::create_dir(&recording).unwrap();
            let last_write = SystemTime::now() - Duration::from_hours(days * 24);
            let opened = fs::File::open(&recording).unwrap();
            opened.set_modified(last_write).unwrap();
        }

        RecordingsFolder::at(folder.path()).clean_up().unwrap();

        assert_eq!(names_in(folder.path()), ["recent"]);
    }

    #[tokio::test]
    async fn deletes_a_recording_left_without_a_word_once_it_is_surely_over() {
        let folder = tempfile::tempdir().unwrap();
        let recordings = RecordingsFolder::at(folder.path());
        let start = RecordingsFolder::started_at(RECORDING).unwrap();
        let word = RecordingEvent::Said(Utterance {
            end_ms: 2,
            start_ms: 1,
            words: vec![],
        });
        let mut kept = Vec::new();
        for (minute, event, minutes_ago) in [
            (0, RecordingEvent::Ended { at_ms: 3 }, 61),
            (1, RecordingEvent::Quiet { at_ms: 3 }, 59),
            (2, word, 61),
        ] {
            let started_at = start + minute.minutes();
            let (id, mut file) = recordings.make_recording(started_at).await.unwrap();
            file.add(&event).await.unwrap();
            let events = folder.path().join(&id).join(EVENTS_FILE);
            let opened = fs::File::options().append(true).open(events).unwrap();
            let last_write = SystemTime::now() - Duration::from_mins(minutes_ago);
            opened.set_modified(last_write).unwrap();
            kept.insert(0, id);
        }
        kept.pop();

        recordings.clean_up().unwrap();

        assert_eq!(recordings.list().unwrap(), kept);
    }

    #[tokio::test]
    async fn names_recordings_so_that_the_last_one_sorts_last() {
        let folder = tempfile::tempdir().unwrap();
        let recordings = RecordingsFolder::at(folder.path());
        let start: Timestamp = "2026-12-27T14:00:00Z".parse().unwrap();
        for offset in [90_000_000, 0, 4, 3_600_000] {
            let started_at = start + offset.milliseconds();
            recordings.make_recording(started_at).await.unwrap();
        }
        fs::write(folder.path().join(".DS_Store"), "").unwrap();

        let names = recordings.list().unwrap();
        assert_eq!(
            names,
            [
                "20261228-150000000",
                "20261227-150000000",
                "20261227-140000004",
                RECORDING
            ]
        );
        assert_eq!(RecordingsFolder::started_at(RECORDING), Some(start));
    }

    #[test]
    fn has_no_recording_before_the_first_one() {
        let folder = tempfile::tempdir().unwrap();
        let recordings = RecordingsFolder::at(folder.path().join("not-yet"));

        assert_eq!(recordings.list().unwrap(), [""; 0]);
        assert_eq!(recordings.read_events(RECORDING).unwrap(), None);
        recordings.clean_up().unwrap();
    }

    #[tokio::test]
    async fn never_reads_nor_trashes_what_is_not_a_recording() {
        let folder = tempfile::tempdir().unwrap();
        let recordings = RecordingsFolder::at(folder.path().join("screen"));
        let started_at = RecordingsFolder::started_at(RECORDING).unwrap();
        recordings.make_recording(started_at).await.unwrap();
        fs::write(folder.path().join(EVENTS_FILE), "private").unwrap();

        for id in [
            "",
            ".",
            "..",
            "../screen",
            "/",
            "2026-12-27",
            "20261227-1400000",
        ] {
            let trashed = recordings.move_to_trash(id);
            assert!(matches!(trashed, Err(NotTrashed::NoSuchRecording)), "{id}");
            assert_eq!(recordings.read_events(id).unwrap(), None, "{id}");
            assert_eq!(recordings.picture(id, "m1-window.jpg"), None, "{id}");
        }
        assert_eq!(names_in(recordings.path()), [RECORDING]);
    }

    #[test]
    fn finds_a_picture_by_its_name_and_never_out_of_its_recording() {
        let recordings = RecordingsFolder::at("/recordings");
        assert_eq!(
            recordings.picture(RECORDING, "m1-window.jpg"),
            Some(
                Path::new("/recordings")
                    .join(RECORDING)
                    .join("m1-window.jpg")
            )
        );
        for name in [
            "",
            ".",
            "..",
            "../m1.jpg",
            "a/m1.jpg",
            "a/",
            "./m1.jpg",
            "/etc/passwd",
            "..\\m1.jpg",
            "C:m1.jpg",
        ] {
            assert_eq!(recordings.picture(RECORDING, name), None, "{name}");
        }
    }
}
