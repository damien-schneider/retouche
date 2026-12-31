use objc2_app_kit::{NSRunningApplication, NSWorkspace};
use objc2_foundation::NSString;
use retouche_core::geometry::Rect;

use crate::senses::largest_window_of;

const SYSTEM_SETTINGS: &str = "com.apple.systempreferences";

#[derive(Clone, Copy, Debug)]
pub(super) enum Settings {
    Closed,
    /// Or without its window yet.
    Behind,
    /// Its window, down from the top of the main display.
    InFront(Rect),
}

pub(super) fn settings() -> Settings {
    let id = NSString::from_str(SYSTEM_SETTINGS);
    let in_front = NSWorkspace::sharedWorkspace()
        .frontmostApplication()
        .filter(|app| app.bundleIdentifier().is_some_and(|app| app == id));
    if let Some(app) = in_front {
        return largest_window_of(app.processIdentifier())
            .map_or(Settings::Behind, Settings::InFront);
    }
    if NSRunningApplication::runningApplicationsWithBundleIdentifier(&id).is_empty() {
        Settings::Closed
    } else {
        Settings::Behind
    }
}
