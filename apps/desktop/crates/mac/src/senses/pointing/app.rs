use std::process;

use dispatch2::run_on_main;
use objc2::rc::Retained;
use objc2_app_kit::{NSRunningApplication, NSWorkspace};
use objc2_foundation::NSURL;
use retouche_core::pointing::keeps_secrets;
use retouche_core::recording::PointedApp;

pub(super) const UNKNOWN_APP: &str = "Unknown app";

/// The app in front, and its process.
///
/// Opening Retouche puts it in front: what the person works in is behind it. A password manager is
/// none of ours.
pub(in crate::senses) fn app_in_front() -> Option<(PointedApp, i32)> {
    // The workspace only follows what is in front on the main thread.
    let app = run_on_main(|_| NSWorkspace::sharedWorkspace().frontmostApplication())?;
    let pid = app.processIdentifier();
    (!is_retouche(pid) && !is_secret(&app)).then(|| (pointed_app(&app), pid))
}

/// What the owner of a window is to a recording.
pub(super) enum Owner {
    App(PointedApp),
    /// A password manager: nothing of it is looked at.
    Secret,
    Unknown,
}

impl Owner {
    pub(super) fn of(pid: i32) -> Self {
        NSRunningApplication::runningApplicationWithProcessIdentifier(pid).map_or(
            Self::Unknown,
            |app| {
                if is_secret(&app) {
                    Self::Secret
                } else {
                    Self::App(pointed_app(&app))
                }
            },
        )
    }
}

fn is_secret(app: &NSRunningApplication) -> bool {
    app.bundleIdentifier()
        .is_some_and(|id| keeps_secrets(&id.to_string()))
}

pub(super) fn is_retouche(pid: i32) -> bool {
    u32::try_from(pid) == Ok(process::id())
}

fn pointed_app(app: &NSRunningApplication) -> PointedApp {
    PointedApp {
        name: app
            .localizedName()
            .or_else(|| app.bundleIdentifier())
            .map_or_else(|| UNKNOWN_APP.to_owned(), |name| name.to_string()),
        path: app
            .bundleURL()
            .or_else(|| app.executableURL())
            .and_then(|url: Retained<NSURL>| url.path())
            .map(|path| path.to_string()),
        folder: None,
        pid: u32::try_from(app.processIdentifier()).ok(),
    }
}
