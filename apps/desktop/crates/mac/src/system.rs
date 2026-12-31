//! What an app asks of macOS besides its senses and its windows.

use std::path::Path;

use objc2::AnyThread;
use objc2::rc::Retained;
use objc2_app_kit::{NSBitmapImageFileType, NSBitmapImageRep, NSImage, NSWorkspace};
use objc2_core_graphics::CGImage;
use objc2_foundation::{NSDictionary, NSPoint, NSRect, NSSize, NSString, NSURL};

/// Twice what a page shows, for a sharp display.
const ICON_PIXELS: f64 = 64.0;

/// The icon of an app, as a PNG.
#[must_use]
pub fn app_icon(app: &Path) -> Option<Vec<u8>> {
    if !app.exists() {
        return None;
    }
    let path = NSString::from_str(app.to_str()?);
    let icon = drawn(&NSWorkspace::sharedWorkspace().iconForFile(&path))?;
    let bitmap = NSBitmapImageRep::initWithCGImage(NSBitmapImageRep::alloc(), &icon);
    // SAFETY: A PNG takes no property, and gets none.
    let png = unsafe {
        bitmap.representationUsingType_properties(NSBitmapImageFileType::PNG, &NSDictionary::new())
    };
    Some(png?.to_vec())
}

fn drawn(icon: &NSImage) -> Option<Retained<CGImage>> {
    let mut frame = NSRect::new(NSPoint::ZERO, NSSize::new(ICON_PIXELS, ICON_PIXELS));
    // SAFETY: The frame outlives the call, which reads no other pointer.
    unsafe { icon.CGImageForProposedRect_context_hints(&raw mut frame, None, None) }
}

/// Whether a process still runs. One of another person counts as gone: it writes nothing here.
#[must_use]
pub fn is_alive(process: i32) -> bool {
    rustix::process::Pid::from_raw(process)
        .is_some_and(|process| rustix::process::test_kill_process(process).is_ok())
}

/// In the browser of the person.
pub fn open_web_page(address: &str) {
    if let Some(address) = NSURL::URLWithString(&NSString::from_str(address)) {
        NSWorkspace::sharedWorkspace().openURL(&address);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_app_has_an_icon_and_a_missing_one_has_none() {
        let icon = app_icon(Path::new("/System/Applications/Notes.app")).unwrap();
        assert!(icon.starts_with(b"\x89PNG"));
        assert_eq!(app_icon(Path::new("/Applications/None.app")), None);
    }

    #[test]
    fn this_process_is_alive() {
        let own = i32::try_from(std::process::id()).unwrap();
        assert!(is_alive(own));
        assert!(!is_alive(0));
        assert!(!is_alive(i32::MAX));
    }
}
