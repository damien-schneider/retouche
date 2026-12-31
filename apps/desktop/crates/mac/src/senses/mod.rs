mod clipboard;
mod microphone;
mod mouse;
mod pictures;
mod pointing;

use std::fmt;

use objc2::rc::autoreleasepool;
use retouche_core::geometry::Rect;
use retouche_core::pictures::ScreenPictures;
use retouche_core::pointing::Sighting;
use retouche_core::selecting::CopiedText;
use retouche_core::senses::{InFront, MicrophoneMissing, OpenSenses, Senses};
use tokio::sync::mpsc;

pub(crate) use pointing::largest_window_of;

use clipboard::text_in_clipboard;
use microphone::Microphone;
use mouse::{Mouse, MouseTeller};
use pictures::{screen_pictures, window_picture};
use pointing::{ElementReader, WindowUnderPointer, app_in_front};

/// The microphone and the screen of this Mac.
///
/// Some of it is asked on the main thread, which must be running its loop and never wait for an
/// answer from here.
#[derive(Default)]
pub struct MacSenses {
    copies: clipboard::Watch,
    reader: ElementReader,
}

impl MacSenses {
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }
}

impl Senses for MacSenses {
    fn open(&self) -> Result<OpenSenses, MicrophoneMissing> {
        let (tell_audio, audio) = mpsc::unbounded_channel();
        let (tell_clicks, clicks) = mpsc::unbounded_channel();
        let (tell_releases, releases) = mpsc::unbounded_channel();
        let microphone = Microphone::open(tell_audio)?;
        self.copies.start();
        let mouse = Mouse::new(MouseTeller {
            clicks: tell_clicks,
            releases: tell_releases,
        });
        Ok(OpenSenses {
            audio,
            clicks,
            releases,
            close: Box::new(move || drop((microphone, mouse))),
        })
    }

    fn in_front(&self) -> Option<InFront> {
        autoreleasepool(|_| {
            let (app, pid) = app_in_front()?;
            Some(self.reader.in_front(app, pid))
        })
    }

    fn copied(&self) -> Option<CopiedText> {
        autoreleasepool(|_| self.copies.copy_of_selection())
    }

    fn has_new_copy(&self) -> bool {
        autoreleasepool(|_| self.copies.has_new_copy())
    }

    fn clipboard(&self) -> Option<CopiedText> {
        autoreleasepool(|_| text_in_clipboard())
    }

    fn under_pointer(&self) -> Option<Sighting> {
        autoreleasepool(|_| self.reader.sighting(WindowUnderPointer::current()?))
    }

    fn pictures(&self, window: Rect, element: Option<Rect>) -> Option<ScreenPictures> {
        autoreleasepool(|_| screen_pictures(window, element))
    }

    fn window_picture(&self, window: Rect) -> Option<Vec<u8>> {
        autoreleasepool(|_| window_picture(window))
    }
}

impl fmt::Debug for MacSenses {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.debug_struct("MacSenses").finish_non_exhaustive()
    }
}
