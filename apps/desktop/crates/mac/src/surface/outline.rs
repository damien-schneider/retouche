use std::cell::Cell;

use objc2::rc::Retained;
use objc2::{MainThreadMarker, MainThreadOnly};
use objc2_app_kit::{NSAnimatablePropertyContainer, NSColor, NSScreenSaverWindowLevel, NSView};
use objc2_foundation::{NSRect, NSString};
use retouche_core::pointing::Outline;

use super::parts::motion::{Motion, fade_out};
use super::parts::panel::{ActivePanel, clear_panel};
use super::parts::placement::{grown, ns_rect, turned_over};

/// The title of the one window of Retouche that pictures show. The captions and the bar would hide
/// the page.
pub const OUTLINE_WINDOW_TITLE: &str = "Retouche outline";

const COLOR: (f64, f64, f64) = (1.0, 105.0 / 255.0, 0.0);
const CORNER_RADIUS: f64 = 6.0;
const MARGIN: f64 = 3.0;
const WIDTH: f64 = 2.0;

/// The frame around the pointed element. As small as the element: a clear window as big as a
/// display is drawn again at each frame, and costs battery.
#[derive(Debug)]
pub(super) struct OutlineFrame {
    window: Retained<ActivePanel>,
    visit: Cell<Option<u64>>,
}

impl OutlineFrame {
    pub(super) fn new(mtm: MainThreadMarker) -> Self {
        // Above menus, which can be pointed at too.
        let window = clear_panel(NSScreenSaverWindowLevel, mtm);
        window.setIgnoresMouseEvents(true);
        window.setTitle(&NSString::from_str(OUTLINE_WINDOW_TITLE));
        window.setAlphaValue(0.0);
        window.setContentView(Some(&border(mtm)));
        Self {
            window,
            visit: Cell::new(None),
        }
    }

    pub(super) fn show(&self, outline: Option<Outline>, mtm: MainThreadMarker) {
        let before = self.visit.replace(outline.map(|outline| outline.visit));
        let Some(outline) = outline else {
            fade_out(&self.window);
            return;
        };
        let frame = ns_rect(grown(turned_over(outline.frame, mtm), MARGIN));
        if before == Some(outline.visit) {
            // The element moves: a page scrolls. Any easing would trail behind.
            self.window.setFrame_display(frame, true);
        } else {
            self.appear_at(frame, before.is_some());
        }
    }

    fn appear_at(&self, frame: NSRect, was_shown: bool) {
        let window = self.window.clone();
        if !was_shown {
            window.setFrame_display(frame, true);
            window.orderFrontRegardless();
        }
        Motion::Fitting.animate(
            move || {
                window.animator().setAlphaValue(1.0);
                window.animator().setFrame_display(frame, true);
            },
            || {},
        );
    }
}

fn border(mtm: MainThreadMarker) -> Retained<NSView> {
    let view = NSView::initWithFrame(NSView::alloc(mtm), NSRect::ZERO);
    view.setWantsLayer(true);
    if let Some(layer) = view.layer() {
        let color = NSColor::colorWithSRGBRed_green_blue_alpha(COLOR.0, COLOR.1, COLOR.2, 1.0);
        layer.setBorderColor(Some(&color.CGColor()));
        layer.setBorderWidth(WIDTH);
        layer.setCornerRadius(CORNER_RADIUS);
    }
    view
}
