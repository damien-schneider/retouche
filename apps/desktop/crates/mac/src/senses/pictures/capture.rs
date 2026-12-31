use std::process;
use std::sync::mpsc::{self, SyncSender};

use block2::RcBlock;
use objc2::AnyThread;
use objc2::rc::Retained;
use objc2_core_foundation::{CFRetained, CGRect};
use objc2_core_graphics::{CGImage, kCGColorSpaceSRGB};
use objc2_foundation::{NSArray, NSError};
use objc2_screen_capture_kit::{
    SCContentFilter, SCDisplay, SCRunningApplication, SCScreenshotManager, SCShareableContent,
    SCStreamConfiguration, SCWindow,
};
use retouche_core::geometry::Rect;
use retouche_core::pointing::keeps_secrets;

use crate::surface::OUTLINE_WINDOW_TITLE;

/// A whole display, without password managers, nor Retouche but for its outline.
pub(super) struct DisplayPicture {
    pub(super) frame: Rect,
    pub(super) image: CFRetained<CGImage>,
}

#[derive(Debug, thiserror::Error)]
pub(super) enum CaptureError {
    #[error("macOS refused: {0}")]
    Refused(String),
    #[error("macOS never answered")]
    Unanswered,
}

impl DisplayPicture {
    pub(super) fn showing_most_of(window: Rect) -> Result<Option<Self>, CaptureError> {
        let shown = shown_on_screen()?;
        // SAFETY: What is shown never changes once given.
        let displays = unsafe { shown.displays() };
        let displays = displays.iter().map(|display| {
            // SAFETY: As above.
            let frame = rect(unsafe { display.frame() });
            (display, frame)
        });
        let Some((display, frame)) = showing_most(displays, window) else {
            return Ok(None);
        };
        let image = picture_of(&display, &shown)?;
        Ok(Some(Self { frame, image }))
    }
}

fn showing_most<Display>(
    displays: impl Iterator<Item = (Display, Rect)>,
    window: Rect,
) -> Option<(Display, Rect)> {
    displays
        .filter_map(|(display, frame)| {
            let shown = frame.intersection(window)?.area();
            Some((display, frame, shown))
        })
        .max_by(|(.., one), (.., other)| one.total_cmp(other))
        .map(|(display, frame, _)| (display, frame))
}

fn shown_on_screen() -> Result<Retained<SCShareableContent>, CaptureError> {
    let (tell, told) = mpsc::sync_channel(1);
    let answer = RcBlock::new(move |shown: *mut SCShareableContent, error: *mut NSError| {
        // SAFETY: Both are null or alive for the length of the call.
        unsafe { answer_with(&tell, Retained::retain(shown), error) };
    });
    // SAFETY: The block only sends what it is given, which any thread can do.
    unsafe {
        SCShareableContent::getShareableContentExcludingDesktopWindows_onScreenWindowsOnly_completionHandler(false, true, &answer);
    }
    // Ours would keep the channel open, and the wait below without an end.
    drop(answer);
    told.recv().map_err(|_| CaptureError::Unanswered)?
}

fn picture_of(
    display: &SCDisplay,
    shown: &SCShareableContent,
) -> Result<CFRetained<CGImage>, CaptureError> {
    let filter = filter_of_what_can_be_seen(display, shown);
    let configuration = in_full_size(&filter);
    let (tell, told) = mpsc::sync_channel(1);
    let answer = RcBlock::new(move |image: *mut CGImage, error: *mut NSError| {
        // SAFETY: Both are null or alive for the length of the call.
        unsafe {
            let image = std::ptr::NonNull::new(image).map(|image| CFRetained::retain(image));
            answer_with(&tell, image, error);
        }
    });
    // SAFETY: The block only sends what it is given, which any thread can do.
    unsafe {
        SCScreenshotManager::captureImageWithFilter_configuration_completionHandler(
            &filter,
            &configuration,
            Some(&answer),
        );
    }
    drop(answer);
    told.recv().map_err(|_| CaptureError::Unanswered)?
}

/// # Safety
/// `error` is null or alive.
unsafe fn answer_with<T>(
    tell: &SyncSender<Result<T, CaptureError>>,
    answer: Option<T>,
    error: *mut NSError,
) {
    // SAFETY: As promised by whoever calls.
    let error = unsafe { error.as_ref() };
    let refused = || {
        CaptureError::Refused(error.map_or_else(String::new, |error| {
            error.localizedDescription().to_string()
        }))
    };
    // Whoever asked waits for it, and asks for one answer only.
    let _ = tell.send(answer.ok_or_else(refused));
}

/// The captions and the bar would hide the app. The outline shows what is pointed at. Of a password
/// manager, an agent sees nothing, even when it is in the background.
fn filter_of_what_can_be_seen(
    display: &SCDisplay,
    shown: &SCShareableContent,
) -> Retained<SCContentFilter> {
    // SAFETY: What is shown never changes once given.
    unsafe {
        let hidden: Vec<_> = shown
            .applications()
            .iter()
            .filter(|app| is_retouche(app) || keeps_secrets(&app.bundleIdentifier().to_string()))
            .collect();
        let outline: Vec<_> = shown
            .windows()
            .iter()
            .filter(|window| is_outline(window))
            .collect();
        SCContentFilter::initWithDisplay_excludingApplications_exceptingWindows(
            SCContentFilter::alloc(),
            display,
            &NSArray::from_retained_slice(&hidden),
            &NSArray::from_retained_slice(&outline),
        )
    }
}

fn is_retouche(app: &SCRunningApplication) -> bool {
    // SAFETY: What is shown never changes once given.
    u32::try_from(unsafe { app.processID() }) == Ok(process::id())
}

fn is_outline(window: &SCWindow) -> bool {
    // SAFETY: What is shown never changes once given.
    let (owner, title) = unsafe { (window.owningApplication(), window.title()) };
    owner.is_some_and(|owner| is_retouche(&owner))
        && title.is_some_and(|title| title.to_string() == OUTLINE_WINDOW_TITLE)
}

fn in_full_size(filter: &SCContentFilter) -> Retained<SCStreamConfiguration> {
    // SAFETY: The filter never changes once made, and nobody else has the configuration yet.
    unsafe {
        let size = filter.contentRect().size;
        let scale = f64::from(filter.pointPixelScale());
        let configuration = SCStreamConfiguration::new();
        configuration.setWidth(pixels(size.width * scale));
        configuration.setHeight(pixels(size.height * scale));
        // Colors are read from it: a wide display has names of its own for them.
        configuration.setColorSpaceName(kCGColorSpaceSRGB);
        configuration
    }
}

#[expect(
    clippy::cast_possible_truncation,
    clippy::cast_sign_loss,
    reason = "a display is some thousand pixels wide"
)]
const fn pixels(length: f64) -> usize {
    length as usize
}

const fn rect(rect: CGRect) -> Rect {
    Rect {
        x: rect.origin.x,
        y: rect.origin.y,
        width: rect.size.width,
        height: rect.size.height,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const LEFT: Rect = Rect {
        x: -1000.0,
        y: 0.0,
        width: 1000.0,
        height: 800.0,
    };
    const MAIN: Rect = Rect {
        x: 0.0,
        y: 0.0,
        width: 1000.0,
        height: 800.0,
    };

    fn display_for(x: f64) -> Option<&'static str> {
        let window = Rect {
            x,
            y: 100.0,
            width: 500.0,
            height: 500.0,
        };
        showing_most([("left", LEFT), ("main", MAIN)].into_iter(), window).map(|(name, _)| name)
    }

    #[test]
    fn the_display_that_shows_most_of_the_window_is_the_one_pictured() {
        assert_eq!(display_for(-400.0), Some("left"));
        assert_eq!(display_for(-100.0), Some("main"));
        assert_eq!(display_for(5000.0), None);
    }
}
