use std::io;
use std::path::{Path, PathBuf};

use tokio::fs::{DirBuilder, File, OpenOptions};
use tokio::io::AsyncWriteExt;

use crate::pictures::ScreenPictures;
use crate::recording::RecordingEvent;

pub(super) const EVENTS_FILE: &str = "events.jsonl";

/// A recording being written. Lines are only ever added, so a reader never finds one half changed.
#[derive(Debug)]
pub struct RecordingFile {
    folder: PathBuf,
    events: File,
    lines: u32,
    has_words: bool,
}

impl RecordingFile {
    pub async fn create(folder: PathBuf) -> io::Result<Self> {
        private_folders().create(&folder).await?;
        let events = private_file(&folder.join(EVENTS_FILE)).await?;
        Ok(Self {
            folder,
            events,
            lines: 0,
            has_words: false,
        })
    }

    #[must_use]
    pub const fn lines(&self) -> u32 {
        self.lines
    }

    pub async fn add(&mut self, event: &RecordingEvent) -> io::Result<()> {
        // One write for the line and its end: a reader takes a line without an end as not there yet.
        let line = event.to_line()?;
        self.events.write_all(line.as_bytes()).await?;
        // The write goes on after `write_all` returns. A disk that refuses it says so here.
        self.events.flush().await?;
        self.lines += 1;
        self.has_words |= matches!(event, RecordingEvent::Said { .. });
        Ok(())
    }

    /// Deletes one without a word: it asks for nothing, as when Record is clicked by mistake.
    pub async fn close(self) -> io::Result<()> {
        if self.has_words {
            return Ok(());
        }
        // Windows deletes no file that is still open.
        drop(self.events);
        tokio::fs::remove_dir_all(self.folder).await
    }

    /// The pictures first: whoever reads the line finds them there.
    pub async fn add_pictures(
        &mut self,
        pictures: ScreenPictures,
        moment: String,
    ) -> io::Result<()> {
        let window = format!("{moment}-window.jpg");
        self.write_picture(&window, &pictures.window).await?;
        let screen = match pictures.screen {
            Some(picture) => {
                let screen = format!("{moment}-screen.jpg");
                self.write_picture(&screen, &picture).await?;
                Some(screen)
            }
            None => None,
        };
        self.add(&RecordingEvent::Pictured {
            colors: pictures.colors,
            moment,
            screen,
            window,
            window_frame: pictures.window_frame.into(),
        })
        .await
    }

    /// The picture first, as above.
    pub async fn add_after_click(
        &mut self,
        window: &[u8],
        moment: String,
        at_ms: u64,
    ) -> io::Result<()> {
        let picture = format!("{moment}-after.jpg");
        self.write_picture(&picture, window).await?;
        self.add(&RecordingEvent::Resulted {
            at_ms,
            moment,
            picture,
        })
        .await
    }

    async fn write_picture(&self, name: &str, jpeg: &[u8]) -> io::Result<()> {
        let mut file = private_file(&self.folder.join(name)).await?;
        file.write_all(jpeg).await?;
        file.flush().await
    }
}

fn private_folders() -> DirBuilder {
    let mut builder = DirBuilder::new();
    builder.recursive(true);
    #[cfg(unix)]
    builder.mode(0o700);
    builder
}

async fn private_file(path: &Path) -> io::Result<File> {
    let mut options = OpenOptions::new();
    options.write(true).create(true).truncate(true);
    #[cfg(unix)]
    options.mode(0o600);
    options.open(path).await
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::*;
    use crate::geometry::{Frame, Point};
    use crate::recording::{
        CodeLines, Moment, Place, PointedApp, PointedElement, PointedPage, Selection,
        SurroundingElement, Utterance, Word,
    };

    /// The recording the tests of `retouche look` read.
    const SHARED_RECORDING: &str = concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../../../packages/retouche/src/server/screen/__tests__/recording.jsonl"
    );

    /// Another, with the fields the first one leaves out.
    const SHARED_ADDITIONS: &str = concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../../../packages/retouche/src/server/screen/__tests__/recording-additions.jsonl"
    );

    fn settings() -> Place {
        Place {
            app: PointedApp {
                name: "Dia".into(),
                path: Some("/Applications/Dia.app".into()),
                // Never written.
                pid: Some(4),
                ..PointedApp::default()
            },
            page: Some(PointedPage {
                folder: Some("/Users/sam/code/shop/apps/web".into()),
                title: Some("Settings".into()),
                url: "http://localhost:3000/settings?tab=team".into(),
            }),
            window: Some("Settings - Dia".into()),
            ..Place::default()
        }
    }

    fn button() -> Moment {
        Moment {
            id: "m1".into(),
            at_ms: 1000,
            pointer: Point { x: 60, y: 140 },
            place: settings(),
            element: PointedElement {
                classes: vec!["btn".into(), "btn-primary".into()],
                frame: frame(40, 120, 260, 50),
                id: Some("save".into()),
                label: "Save changes".into(),
                role: "button".into(),
                ..PointedElement::default()
            },
            inside: vec![SurroundingElement {
                classes: vec!["settings-form".into()],
                id: None,
                label: Some("Settings".into()),
                role: "form".into(),
            }],
        }
    }

    fn native_text() -> Moment {
        Moment {
            id: "m2".into(),
            at_ms: 3000,
            pointer: Point { x: 12, y: 14 },
            place: Place {
                app: PointedApp {
                    name: "Notes".into(),
                    ..PointedApp::default()
                },
                ..Place::default()
            },
            element: PointedElement {
                frame: frame(10, 10, 100, 20),
                label: "Groceries".into(),
                role: "static text".into(),
                ..PointedElement::default()
            },
            inside: vec![],
        }
    }

    fn two_lines() -> Selection {
        Selection {
            id: "s1".into(),
            at_ms: 2700,
            text: "const total = 0;\nreturn total;".into(),
            place: Place {
                app: PointedApp {
                    name: "Zed".into(),
                    path: Some("/Applications/Zed.app".into()),
                    ..PointedApp::default()
                },
                window: Some("shop".into()),
                ..Place::default()
            },
            code: Some(CodeLines {
                file: "/Users/sam/code/shop/src/cart.ts".into(),
                first_line: 12,
                last_line: 13,
            }),
        }
    }

    const fn frame(x: i32, y: i32, width: i32, height: i32) -> Frame {
        Frame {
            height,
            width,
            x,
            y,
        }
    }

    fn sentence() -> Utterance {
        let words = [(1200, "Ce"), (1500, "bouton"), (3300, "et"), (3500, "ça.")];
        Utterance {
            end_ms: 3900,
            start_ms: 1200,
            words: words
                .map(|(at_ms, text)| Word {
                    at_ms,
                    text: text.into(),
                })
                .into(),
        }
    }

    fn every_event() -> [RecordingEvent; 14] {
        let moment = || "m1".to_owned();
        [
            RecordingEvent::started(
                "2026-12-27T14:00:00Z".parse().unwrap(),
                None,
                Some("fr-FR".into()),
                4242,
            ),
            RecordingEvent::Focused {
                at_ms: 100,
                place: settings(),
            },
            RecordingEvent::Pointed(button()),
            RecordingEvent::Speaking { at_ms: 1200 },
            RecordingEvent::Clicked {
                at_ms: 1900,
                moment: moment(),
            },
            RecordingEvent::Left {
                at_ms: 2600,
                moment: moment(),
            },
            RecordingEvent::Selected(two_lines()),
            RecordingEvent::Pointed(native_text()),
            RecordingEvent::Pictured {
                colors: vec![],
                moment: moment(),
                screen: Some("m1-screen.jpg".into()),
                window: "m1-window.jpg".into(),
                window_frame: frame(0, 38, 1440, 900),
            },
            RecordingEvent::Said(sentence()),
            RecordingEvent::Speaking { at_ms: 5000 },
            RecordingEvent::Quiet { at_ms: 5600 },
            RecordingEvent::Deselected { at_ms: 5800 },
            RecordingEvent::Ended { at_ms: 6000 },
        ]
    }

    fn in_terminal() -> Place {
        Place {
            app: PointedApp {
                name: "Ghostty".into(),
                ..PointedApp::default()
            },
            projects: vec!["/Users/sam/code/blog".into(), "/Users/sam/code/shop".into()],
            ..Place::default()
        }
    }

    fn additions() -> [RecordingEvent; 7] {
        let moment = || "m1".to_owned();
        let link = PointedElement {
            address: Some("http://localhost:3000/cart".into()),
            states: vec!["disabled".into()],
            ..button().element
        };
        [
            RecordingEvent::started(
                "2026-12-27T14:00:00Z".parse().unwrap(),
                Some("20261227-130000000".into()),
                None,
                4242,
            ),
            RecordingEvent::Focused {
                at_ms: 100,
                place: in_terminal(),
            },
            RecordingEvent::Pointed(Moment {
                element: link,
                ..button()
            }),
            RecordingEvent::Clicked {
                at_ms: 1900,
                moment: moment(),
            },
            RecordingEvent::Pictured {
                colors: vec!["#ff6900".into(), "#ffffff".into()],
                moment: moment(),
                screen: None,
                window: "m1-window.jpg".into(),
                window_frame: frame(0, 38, 1440, 900),
            },
            RecordingEvent::Resulted {
                at_ms: 1900,
                moment: moment(),
                picture: "m1-after.jpg".into(),
            },
            RecordingEvent::Ended { at_ms: 6000 },
        ]
    }

    async fn written(events: impl IntoIterator<Item = RecordingEvent>) -> String {
        let folder = tempfile::tempdir().unwrap();
        let recording = folder.path().join("one");
        let mut file = RecordingFile::create(recording.clone()).await.unwrap();
        for event in events {
            file.add(&event).await.unwrap();
        }
        let written = fs::read_to_string(recording.join(EVENTS_FILE)).unwrap();
        assert_eq!(
            written.lines().count(),
            usize::try_from(file.lines()).unwrap()
        );
        written
    }

    #[tokio::test]
    async fn writes_the_lines_retouche_look_reads() {
        for (events, shared) in [
            (every_event().to_vec(), SHARED_RECORDING),
            (additions().to_vec(), SHARED_ADDITIONS),
        ] {
            assert_eq!(written(events).await, fs::read_to_string(shared).unwrap());
        }
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn keeps_recordings_from_the_other_accounts_of_the_computer() {
        use std::os::unix::fs::PermissionsExt;

        let folder = tempfile::tempdir().unwrap();
        let recording = folder.path().join("one");
        let mut file = RecordingFile::create(recording.clone()).await.unwrap();
        let pictures = ScreenPictures {
            window: vec![1],
            window_frame: crate::geometry::Rect::default(),
            screen: None,
            colors: vec![],
        };
        file.add_pictures(pictures, "m1".into()).await.unwrap();
        file.add_after_click(&[1], "m1".into(), 0).await.unwrap();

        let permissions = |file: &Path| fs::metadata(file).unwrap().permissions().mode() & 0o777;
        assert_eq!(permissions(&recording), 0o700);
        assert_eq!(permissions(&recording.join(EVENTS_FILE)), 0o600);
        assert_eq!(permissions(&recording.join("m1-window.jpg")), 0o600);
        assert_eq!(permissions(&recording.join("m1-after.jpg")), 0o600);
    }
}
