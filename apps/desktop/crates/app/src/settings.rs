use std::path::PathBuf;
use std::time::Duration;
use std::{fs, io};

use serde::{Deserialize, Serialize};
use specta::Type;
use tokio::sync::watch;

/// A drag changes them at each frame.
const SETTLED_AFTER: Duration = Duration::from_millis(500);

/// What is found again at the next launch.
#[derive(Clone, Debug, Default, Deserialize, PartialEq, Serialize)]
#[serde(default, rename_all = "camelCase")]
pub(crate) struct Saved {
    /// The id of a hearing.
    pub(crate) hearing: Option<String>,
    /// The one picked before it, of the other transcriber: found again as the person goes back to it.
    pub(crate) other_hearing: Option<String>,
    /// By their codes, for Mistral online. Empty for any.
    pub(crate) spoken_languages: Vec<String>,
    /// In points, as the system counts them.
    pub(crate) bar_foot: Option<(f64, f64)>,
    pub(crate) transcript_size: Option<(f64, f64)>,
    /// Of the list of recordings.
    pub(crate) list_width: Option<f64>,
    pub(crate) is_list_hidden: bool,
    pub(crate) theme: Theme,
}

#[derive(Clone, Copy, Debug, Default, Deserialize, Eq, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub(crate) enum Theme {
    #[default]
    System,
    Light,
    Dark,
}

#[derive(Debug)]
pub(crate) struct Settings {
    path: PathBuf,
    saved: watch::Sender<Saved>,
}

impl Settings {
    /// Starts afresh from a file that can't be read: nothing in it is worth stopping for.
    pub(crate) fn open(path: PathBuf) -> Self {
        let saved = read(&path).unwrap_or_else(|error| {
            if error.kind() != io::ErrorKind::NotFound {
                tracing::error!(%error, "the settings can't be read");
            }
            Saved::default()
        });
        Self {
            path,
            saved: watch::Sender::new(saved),
        }
    }

    pub(crate) fn get(&self) -> Saved {
        self.saved.borrow().clone()
    }

    pub(crate) fn change(&self, change: impl FnOnce(&mut Saved)) {
        self.saved.send_if_modified(|saved| {
            let before = saved.clone();
            change(saved);
            *saved != before
        });
    }

    pub(crate) async fn keep_saving(&self) {
        let mut saved = self.saved.subscribe();
        while saved.changed().await.is_ok() {
            tokio::time::sleep(SETTLED_AFTER).await;
            saved.mark_unchanged();
            self.save();
        }
    }

    pub(crate) fn save(&self) {
        if let Err(error) = self.write() {
            tracing::error!(%error, "the settings can't be saved");
        }
    }

    fn write(&self) -> io::Result<()> {
        if let Some(folder) = self.path.parent() {
            fs::create_dir_all(folder)?;
        }
        // Moved into place whole: quitting halfway would leave half a file.
        let written = self.path.with_extension("json.new");
        fs::write(&written, serde_json::to_vec_pretty(&self.get())?)?;
        fs::rename(written, &self.path)
    }
}

fn read(path: &PathBuf) -> io::Result<Saved> {
    Ok(serde_json::from_slice(&fs::read(path)?)?)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_is_saved_is_found_again() -> io::Result<()> {
        let folder = tempfile::tempdir()?;
        let path = folder.path().join("new folder/settings.json");
        let settings = Settings::open(path.clone());
        settings.change(|saved| saved.bar_foot = Some((12.0, 340.5)));
        settings.save();
        assert_eq!(Settings::open(path).get().bar_foot, Some((12.0, 340.5)));
        Ok(())
    }

    #[test]
    fn a_file_of_an_earlier_version_keeps_what_it_says() -> io::Result<()> {
        let folder = tempfile::tempdir()?;
        let path = folder.path().join("settings.json");
        fs::write(
            &path,
            "{\"hearing\":\"mistral\",\"barCorner\":[961.0,207.0]}",
        )?;
        let saved = Settings::open(path).get();
        assert_eq!(saved.hearing.as_deref(), Some("mistral"));
        assert_eq!(saved.theme, Theme::System);
        assert!(!saved.is_list_hidden);
        Ok(())
    }

    #[test]
    fn a_broken_file_starts_afresh() -> io::Result<()> {
        let folder = tempfile::tempdir()?;
        let path = folder.path().join("settings.json");
        fs::write(&path, "{\"hearing\":")?;
        assert_eq!(Settings::open(path).get(), Saved::default());
        Ok(())
    }
}
