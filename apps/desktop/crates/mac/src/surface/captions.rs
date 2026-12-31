use objc2::MainThreadMarker;
use objc2::rc::Retained;
use objc2_app_kit::{NSAutoresizingMaskOptions, NSStatusWindowLevel, NSWindow};
use objc2_foundation::NSSize;
use retouche_core::geometry::Rect;

use super::HostedPage;
use super::parts::panel::{BarPanel, FLOATING, become_panel};
use super::parts::placement::{ns_rect, rect, screen_under_pointer, sized};

/// Two lines.
const SIZE: NSSize = NSSize::new(792.0, 110.0);
/// Clear of the bar, where it rests.
const BOTTOM_MARGIN: f64 = 112.0;
const ABOVE_TRANSCRIPT: f64 = 16.0;

/// The words as they are heard, over whatever is on screen. Every click goes through.
#[derive(Debug)]
pub(super) struct Captions {
    window: Retained<NSWindow>,
}

impl Captions {
    pub(super) fn new(page: &HostedPage) -> Self {
        let window = become_panel::<BarPanel>(page, FLOATING);
        window.setLevel(NSStatusWindowLevel);
        window.setIgnoresMouseEvents(true);
        window.setContentSize(SIZE);
        page.web_view.setAutoresizingMask(
            NSAutoresizingMaskOptions::ViewWidthSizable
                | NSAutoresizingMaskOptions::ViewHeightSizable,
        );
        page.web_view.setFrame(sized(SIZE));
        if let Some(content) = window.contentView() {
            content.addSubview(&page.web_view);
        }
        Self { window }
    }

    /// The transcript opened, closed or grew under them.
    pub(super) fn make_room(&self, transcript: Option<Rect>, mtm: MainThreadMarker) {
        if self.window.isVisible() {
            self.show(true, transcript, mtm);
        }
    }

    /// Above the transcript when it is in the way. Off the screen when it leaves no room, or when
    /// there is nothing to read: a clear window costs battery.
    pub(super) fn show(&self, has_words: bool, transcript: Option<Rect>, mtm: MainThreadMarker) {
        let place = has_words.then(|| place(transcript, mtm)).flatten();
        let Some(place) = place else {
            self.window.orderOut(None);
            return;
        };
        self.window.setFrame_display(ns_rect(place), true);
        if !self.window.isVisible() {
            self.window.orderFrontRegardless();
        }
    }
}

fn place(transcript: Option<Rect>, mtm: MainThreadMarker) -> Option<Rect> {
    let screen = screen_under_pointer(mtm)?;
    let (whole, visible) = (rect(screen.frame()), rect(screen.visibleFrame()));
    let resting = Rect {
        x: whole.x + (whole.width - SIZE.width) / 2.0,
        y: visible.y + BOTTOM_MARGIN,
        width: SIZE.width,
        height: SIZE.height,
    };
    let in_the_way = transcript.filter(|open| resting.intersection(*open).is_some());
    let raised = in_the_way.map_or(resting, |open| Rect {
        y: open.max_y() + ABOVE_TRANSCRIPT,
        ..resting
    });
    (raised.max_y() <= whole.max_y()).then_some(raised)
}
