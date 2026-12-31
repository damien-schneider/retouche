use std::ptr::NonNull;

use block2::RcBlock;
use objc2::MainThreadMarker;
use objc2::rc::Retained;
use objc2_app_kit::{
    NSApplicationDidChangeScreenParametersNotification, NSEvent, NSScreen, NSWindow,
};
use objc2_foundation::{
    NSNotification, NSNotificationCenter, NSNotificationName, NSPoint, NSRect, NSSize,
};
use retouche_core::geometry::Rect;

/// What the transcript keeps clear of the edges of the screen.
const SCREEN_MARGIN: f64 = 8.0;

/// Rectangles here count up from the bottom of the main display, as windows do.
pub(in crate::surface) const fn rect(frame: NSRect) -> Rect {
    Rect {
        x: frame.origin.x,
        y: frame.origin.y,
        width: frame.size.width,
        height: frame.size.height,
    }
}

pub(in crate::surface) const fn ns_rect(frame: Rect) -> NSRect {
    NSRect::new(
        NSPoint::new(frame.x, frame.y),
        NSSize::new(frame.width, frame.height),
    )
}

pub(in crate::surface) const fn sized(size: NSSize) -> NSRect {
    NSRect::new(NSPoint::ZERO, size)
}

pub(in crate::surface) const fn moved(frame: Rect, dx: f64, dy: f64) -> Rect {
    Rect {
        x: frame.x + dx,
        y: frame.y + dy,
        ..frame
    }
}

pub(in crate::surface) fn grown(frame: Rect, by: f64) -> Rect {
    Rect {
        x: frame.x - by,
        y: frame.y - by,
        width: by.mul_add(2.0, frame.width),
        height: by.mul_add(2.0, frame.height),
    }
}

/// `wanted`, whole on the screen that shows most of `near`.
pub(in crate::surface) fn whole_on_screen(wanted: Rect, near: Rect, mtm: MainThreadMarker) -> Rect {
    screen_showing(near, mtm).map_or(wanted, |screen| {
        wanted.brought_inside(grown(rect(screen.visibleFrame()), -SCREEN_MARGIN))
    })
}

/// What can be seen of the screen that shows most of `frame`, without its menu bar and its Dock.
pub(in crate::surface) fn visible_around(frame: Rect, mtm: MainThreadMarker) -> Rect {
    screen_showing(frame, mtm).map_or(frame, |screen| rect(screen.visibleFrame()))
}

/// Of the display in use, above the Dock.
pub(in crate::surface) fn bottom_middle(mtm: MainThreadMarker) -> NSPoint {
    let screen = NSScreen::mainScreen(mtm).map_or(NSRect::ZERO, |screen| screen.visibleFrame());
    NSPoint::new(screen.origin.x + screen.size.width / 2.0, screen.origin.y)
}

/// Whether some of it can be reached: not on a screen that was unplugged.
pub(in crate::surface) fn is_in_view(frame: Rect, mtm: MainThreadMarker) -> bool {
    screen_showing(frame, mtm).is_some()
}

pub(in crate::surface) fn screen_under_pointer(
    mtm: MainThreadMarker,
) -> Option<Retained<NSScreen>> {
    let pointer = NSEvent::mouseLocation();
    NSScreen::screens(mtm).into_iter().find(|screen| {
        let frame = rect(screen.frame());
        (frame.x..frame.max_x()).contains(&pointer.x)
            && (frame.y..=frame.max_y()).contains(&pointer.y)
    })
}

/// Counted down from the top of the main display, or up from its bottom: the same sum turns one
/// into the other.
pub(in crate::surface) fn turned_over(frame: Rect, mtm: MainThreadMarker) -> Rect {
    let main_height = NSScreen::screens(mtm)
        .firstObject()
        .map_or(0.0, |main| main.frame().size.height);
    Rect {
        y: main_height - frame.max_y(),
        ..frame
    }
}

fn screen_showing(frame: Rect, mtm: MainThreadMarker) -> Option<Retained<NSScreen>> {
    let shown = |screen: &NSScreen| {
        frame
            .intersection(rect(screen.visibleFrame()))
            .map_or(0.0, Rect::area)
    };
    NSScreen::screens(mtm)
        .into_iter()
        .filter(|screen| shown(screen) > 0.0)
        .max_by(|one, other| shown(one).total_cmp(&shown(other)))
}

/// Calls `then` each time a display is plugged in, unplugged or resized, for as long as the app runs.
pub fn on_screens_changed(then: impl Fn() + 'static) {
    // SAFETY: A constant of AppKit.
    let changed = unsafe { NSApplicationDidChangeScreenParametersNotification };
    on_each(changed, None, then);
}

/// Calls `then` each time `name` is told of `window`, for as long as the app runs.
pub(in crate::surface) fn on_each(
    name: &NSNotificationName,
    window: Option<&NSWindow>,
    then: impl Fn() + 'static,
) {
    let told = RcBlock::new(move |_: NonNull<NSNotification>| then());
    // SAFETY: Without a queue, it is called where AppKit tells it: on the main thread.
    let observer = unsafe {
        NSNotificationCenter::defaultCenter().addObserverForName_object_queue_usingBlock(
            Some(name),
            window.map(AsRef::as_ref),
            None,
            &told,
        )
    };
    // The center keeps it, and it is never taken out.
    drop(observer);
}
