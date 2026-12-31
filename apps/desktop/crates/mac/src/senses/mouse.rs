use std::cell::Cell;
use std::ptr::NonNull;
use std::sync::{Arc, Mutex, PoisonError, Weak};

use block2::RcBlock;
use dispatch2::{DispatchQueue, MainThreadBound};
use objc2::MainThreadMarker;
use objc2::rc::Retained;
use objc2::runtime::AnyObject;
use objc2_app_kit::{NSEvent, NSEventMask, NSEventModifierFlags, NSEventType};
use objc2_foundation::NSPoint;
use retouche_core::geometry::Rect;
use retouche_core::selecting::MouseRelease;
use tokio::sync::mpsc::UnboundedSender;

use super::pointing::frame_of_window;

type Monitor = Arc<Mutex<Option<MainThreadBound<Retained<AnyObject>>>>>;

/// Clicks in every app but this one, and what the mouse did each time it let go, until it is
/// dropped.
pub(super) struct Mouse {
    monitor: Monitor,
    /// The only one that keeps the streams open: they end with it, before the monitor is removed.
    _tell: Arc<MouseTeller>,
}

pub(super) struct MouseTeller {
    pub(super) clicks: UnboundedSender<()>,
    pub(super) releases: UnboundedSender<MouseRelease>,
}

#[derive(Clone, Copy)]
struct Press {
    point: NSPoint,
    window: isize,
    window_frame: Option<Rect>,
}

impl Mouse {
    pub(super) fn new(tell: MouseTeller) -> Self {
        let tell = Arc::new(tell);
        let monitor = Monitor::default();
        on_main_thread({
            let monitor = Arc::clone(&monitor);
            let tell = Arc::downgrade(&tell);
            move |main_thread| {
                *monitor.lock().unwrap_or_else(PoisonError::into_inner) =
                    monitor_telling(tell).map(|added| MainThreadBound::new(added, main_thread));
            }
        });
        Self {
            monitor,
            _tell: tell,
        }
    }
}

impl Drop for Mouse {
    fn drop(&mut self) {
        let monitor = Arc::clone(&self.monitor);
        on_main_thread(move |main_thread| {
            // Taken out: removed twice, it crashes the app.
            let added = monitor
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .take();
            if let Some(added) = added {
                // SAFETY: It is what AppKit gave for the monitor.
                unsafe { NSEvent::removeMonitor(&added.into_inner(main_thread)) };
            }
        });
    }
}

/// `AppKit` adds and removes monitors on the main thread only. What is asked first runs first, so one
/// is never removed before it was added.
fn on_main_thread(work: impl FnOnce(MainThreadMarker) + Send + 'static) {
    DispatchQueue::main().exec_async(move || {
        if let Some(main_thread) = MainThreadMarker::new() {
            work(main_thread);
        }
    });
}

fn monitor_telling(tell: Weak<MouseTeller>) -> Option<Retained<AnyObject>> {
    let press = Cell::new(None);
    let follow = RcBlock::new(move |event: NonNull<NSEvent>| {
        // SAFETY: AppKit lends the event for the length of the call.
        let event = unsafe { event.as_ref() };
        if let Some(tell) = tell.upgrade() {
            tell.follow(event, &press);
        }
    });
    NSEvent::addGlobalMonitorForEventsMatchingMask_handler(
        NSEventMask::LeftMouseDown | NSEventMask::LeftMouseUp,
        &follow,
    )
}

impl MouseTeller {
    /// Nobody left to tell is how a recording ends.
    fn follow(&self, event: &NSEvent, press: &Cell<Option<Press>>) {
        if event.r#type() == NSEventType::LeftMouseDown {
            press.set(Some(Press::of(event)));
            let _ = self.clicks.send(());
        } else if let Some(press) = press.take() {
            let _ = self.releases.send(press.released_by(event));
        }
    }
}

impl Press {
    fn of(event: &NSEvent) -> Self {
        let window = event.windowNumber();
        Self {
            point: NSEvent::mouseLocation(),
            window,
            window_frame: frame_of_window(window),
        }
    }

    fn released_by(self, event: &NSEvent) -> MouseRelease {
        let point = NSEvent::mouseLocation();
        MouseRelease {
            travel: (point.x - self.point.x).hypot(point.y - self.point.y),
            click_count: u32::try_from(event.clickCount()).unwrap_or_default(),
            is_extending: event.modifierFlags().contains(NSEventModifierFlags::Shift),
            has_moved_window: frame_of_window(self.window) != self.window_frame,
        }
    }
}

#[cfg(test)]
mod tests {
    use tokio::sync::mpsc;

    use super::{Mouse, MouseTeller};

    #[test]
    fn clicks_and_releases_end_when_the_mouse_is_let_go() {
        let (tell_clicks, mut clicks) = mpsc::unbounded_channel();
        let (tell_releases, mut releases) = mpsc::unbounded_channel();

        drop(Mouse::new(MouseTeller {
            clicks: tell_clicks,
            releases: tell_releases,
        }));

        assert_eq!(clicks.blocking_recv(), None);
        assert_eq!(releases.blocking_recv(), None);
    }
}
