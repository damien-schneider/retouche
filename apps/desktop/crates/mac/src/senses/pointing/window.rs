use std::ptr;

use dispatch2::run_on_main;
use objc2_app_kit::{NSEvent, NSWindow};
use objc2_core_foundation::{
    CFArray, CFDictionary, CFNumber, CFRetained, CFString, CFType, CGPoint, CGRect,
};
use objc2_core_graphics::{
    CGEvent, CGRectMakeWithDictionaryRepresentation, CGWindowID, CGWindowListCopyWindowInfo,
    CGWindowListOption, kCGWindowBounds, kCGWindowName, kCGWindowOwnerName, kCGWindowOwnerPID,
};
use retouche_core::geometry::Rect;
use retouche_core::recording::PointedApp;

use super::app::{Owner, UNKNOWN_APP, is_retouche};

type Listed = CFDictionary<CFString, CFType>;

/// The window that would take a click where the pointer is.
pub(in crate::senses) struct WindowUnderPointer {
    pub(super) app: PointedApp,
    pub(super) frame: Rect,
    pub(super) pid: i32,
    pub(super) pointer: CGPoint,
    pub(super) title: Option<String>,
}

impl WindowUnderPointer {
    /// `None` over the desktop, over Retouche's own windows, and over a password manager.
    pub(in crate::senses) fn current() -> Option<Self> {
        let (number, pointer) = window_taking_clicks()?;
        let window = ListedWindow::numbered(number)?;
        if is_retouche(window.pid) {
            return None;
        }
        let app = match Owner::of(window.pid) {
            Owner::App(app) => app,
            Owner::Secret => return None,
            Owner::Unknown => PointedApp {
                name: window.owner.unwrap_or_else(|| UNKNOWN_APP.to_owned()),
                ..PointedApp::default()
            },
        };
        Some(Self {
            app,
            frame: window.frame,
            pid: window.pid,
            pointer,
            title: window.title,
        })
    }
}

pub(in crate::senses) fn frame_of_window(number: isize) -> Option<Rect> {
    let number = CGWindowID::try_from(number).ok()?;
    Some(ListedWindow::numbered(number)?.frame)
}

/// On the screens now. The largest leaves out the menus and the panels of an app.
pub(crate) fn largest_window_of(pid: i32) -> Option<Rect> {
    let listed = CGWindowListCopyWindowInfo(CGWindowListOption::OptionOnScreenOnly, 0)?;
    // SAFETY: As in `numbered`.
    let listed = unsafe { CFRetained::cast_unchecked::<CFArray<Listed>>(listed) };
    listed
        .iter()
        .filter_map(|window| ListedWindow::read(&window))
        .filter(|window| window.pid == pid)
        .map(|window| window.frame)
        .max_by(|one, other| one.area().total_cmp(&other.area()))
}

/// Only `AppKit` skips the windows that let clicks through, which overlays of any app are.
fn window_taking_clicks() -> Option<(CGWindowID, CGPoint)> {
    let (number, pointer) = run_on_main(|main_thread| {
        let number = NSWindow::windowNumberAtPoint_belowWindowWithWindowNumber(
            NSEvent::mouseLocation(),
            0,
            main_thread,
        );
        (number, CGEvent::location(CGEvent::new(None).as_deref()))
    });
    let number = CGWindowID::try_from(number).ok()?;
    (number > 0).then_some((number, pointer))
}

#[derive(Debug, PartialEq)]
struct ListedWindow {
    frame: Rect,
    owner: Option<String>,
    pid: i32,
    title: Option<String>,
}

impl ListedWindow {
    /// `None` for one that closed meanwhile.
    fn numbered(number: CGWindowID) -> Option<Self> {
        let listed = CGWindowListCopyWindowInfo(CGWindowListOption::OptionIncludingWindow, number)?;
        // SAFETY: The list holds dictionaries whose keys are texts, as its documentation says.
        let listed = unsafe { CFRetained::cast_unchecked::<CFArray<Listed>>(listed) };
        Self::first_of(&listed)
    }

    fn first_of(listed: &CFArray<Listed>) -> Option<Self> {
        Self::read(listed.get(0)?.as_ref())
    }

    fn read(window: &Listed) -> Option<Self> {
        // SAFETY: The constants are set for as long as the framework is loaded.
        let (pid, owner, title, bounds) = unsafe {
            (
                window.get(kCGWindowOwnerPID)?,
                window.get(kCGWindowOwnerName),
                window.get(kCGWindowName),
                window.get(kCGWindowBounds)?,
            )
        };
        Some(Self {
            frame: frame(&bounds)?,
            owner: owner.and_then(|owner| text(&owner)),
            pid: pid.downcast_ref::<CFNumber>()?.as_i32()?,
            title: title.and_then(|title| text(&title)),
        })
    }
}

fn frame(bounds: &CFType) -> Option<Rect> {
    let mut frame = CGRect::default();
    // SAFETY: `frame` is there for the call to write in.
    let is_read = unsafe {
        CGRectMakeWithDictionaryRepresentation(bounds.downcast_ref(), ptr::from_mut(&mut frame))
    };
    is_read.then_some(Rect {
        x: frame.origin.x,
        y: frame.origin.y,
        width: frame.size.width,
        height: frame.size.height,
    })
}

/// An app that names nothing says so with an empty text.
fn text(value: &CFType) -> Option<String> {
    let text = value.downcast_ref::<CFString>()?.to_string();
    (!text.is_empty()).then_some(text)
}

#[cfg(test)]
mod tests {
    use objc2_core_foundation::CGSize;
    use objc2_core_graphics::CGRectCreateDictionaryRepresentation;

    use super::*;

    fn listed(title: &str, owner: Option<&str>) -> CFRetained<Listed> {
        let bounds = CGRectCreateDictionaryRepresentation(CGRect::new(
            CGPoint::new(-1440.0, 25.0),
            CGSize::new(1440.0, 875.0),
        ));
        let pid = CFNumber::new_i32(412);
        let title = CFString::from_str(title);
        let owner = owner.map(CFString::from_str);
        // SAFETY: The constants are set for as long as the framework is loaded.
        let (mut keys, mut values) = unsafe {
            (
                vec![kCGWindowBounds, kCGWindowOwnerPID, kCGWindowName],
                vec![&**bounds, &**pid, &**title],
            )
        };
        if let Some(owner) = &owner {
            // SAFETY: As above.
            keys.push(unsafe { kCGWindowOwnerName });
            values.push(&**owner);
        }
        CFDictionary::from_slices(&keys, &values)
    }

    #[test]
    fn the_first_window_listed_is_read() {
        let windows = CFArray::from_objects(&[
            &*listed("Checkout", Some("Browser")),
            &*listed("Another", Some("Editor")),
        ]);

        let window = ListedWindow::first_of(&windows).unwrap();

        assert_eq!(
            window,
            ListedWindow {
                frame: Rect {
                    x: -1440.0,
                    y: 25.0,
                    width: 1440.0,
                    height: 875.0
                },
                owner: Some("Browser".to_owned()),
                pid: 412,
                title: Some("Checkout".to_owned()),
            }
        );
    }

    #[test]
    fn a_window_that_names_nothing_has_no_title_and_no_owner() {
        let window = ListedWindow::first_of(&CFArray::from_objects(&[&*listed("", None)])).unwrap();

        assert_eq!((window.title, window.owner), (None, None));
    }

    #[test]
    fn a_window_that_closed_meanwhile_is_none() {
        let gone = CFArray::<Listed>::from_objects(&[]);

        assert_eq!(ListedWindow::first_of(&gone), None);
    }

    #[test]
    fn only_this_process_is_retouche() {
        assert!(is_retouche(i32::try_from(std::process::id()).unwrap()));
        assert!(!is_retouche(1));
    }
}
