use std::cell::Cell;

use objc2::rc::Retained;
use objc2::{AnyThread, MainThreadMarker, MainThreadOnly};
use objc2_app_kit::{
    NSAutoresizingMaskOptions, NSBezierPath, NSFloatingWindowLevel, NSStatusWindowLevel,
    NSTrackingArea, NSTrackingAreaOptions, NSView, NSWindow,
};
use objc2_foundation::{NSPoint, NSRect, NSSize};
use retouche_core::geometry::Rect;

use super::HostedPage;
use super::parts::glass::CORNER_RADIUS;
use super::parts::mask::keep_only;
use super::parts::motion::{fade_in, fade_out};
use super::parts::pane::Pane;
use super::parts::panel::{BarPanel, FLOATING, become_panel, let_bar_take_keyboard};
use super::parts::placement::{bottom_middle, is_in_view, moved, ns_rect, rect, sized};
use super::parts::shape::Shape;

/// Clear, around the glass: room for its shadow. `src/bar/bar.tsx` leaves the same under what it draws.
const MARGIN: f64 = 24.0;
/// The most the bar ever shows, a card included. Clicks go through what is left clear.
const ROOM: NSSize = NSSize::new(560.0, 400.0);
/// Of the glass, in its window.
const FOOT: NSPoint = NSPoint::new(ROOM.width / 2.0 + MARGIN, MARGIN);
/// Around the middle of the orb, 28 points round: it and its shadow.
const ORB_REACH: f64 = 40.0;

const CARD: Shape = Shape::Rounded(CORNER_RADIUS);

/// The glass, with the page over it, as the orb rises above the glass. It is placed by the middle of
/// its bottom edge, its foot.
#[derive(Debug)]
pub(super) struct Bar {
    window: Retained<NSWindow>,
    dock: Pane,
    /// Above it, what keeps the person from recording or went wrong.
    card: Pane,
    /// Shows the page over the orb and the glass, and nowhere else: clicks go through the rest.
    page: Retained<NSView>,
    web_view: Retained<NSView>,
    /// Zero until the page says how big it is.
    size: Cell<NSSize>,
    card_frame: Cell<Option<Rect>>,
    /// Where the person left it, until it is shown.
    last_foot: Cell<Option<NSPoint>>,
    is_put_away: Cell<bool>,
}

impl Bar {
    pub(super) fn new(
        page: &HostedPage,
        last_foot: Option<NSPoint>,
        mtm: MainThreadMarker,
    ) -> Self {
        let window = become_panel::<BarPanel>(page, FLOATING);
        window.setLevel(NSStatusWindowLevel);
        window.setAllowsToolTipsWhenApplicationIsInactive(true);
        window.setContentSize(window_size());
        light_under_pointer(&page.web_view);
        let room = sized(window_size());
        let dock = Pane::new(Shape::Notched, room, mtm);
        let card = Pane::new(CARD, room, mtm);
        card.view().setAlphaValue(0.0);
        let shown = holding(&page.web_view, mtm);
        if let Some(content) = window.contentView() {
            content.addSubview(dock.view());
            content.addSubview(card.view());
            content.addSubview(&shown);
        }
        Self {
            web_view: page.web_view.clone(),
            window,
            dock,
            card,
            page: shown,
            size: Cell::new(NSSize::ZERO),
            card_frame: Cell::new(None),
            last_foot: Cell::new(last_foot),
            is_put_away: Cell::new(false),
        }
    }

    fn show(&self, mtm: MainThreadMarker) {
        let last = self.last_foot.take();
        self.move_to(last.unwrap_or_else(|| resting_foot(mtm)));
        self.bring_back_in_view(mtm);
        fade_in(&self.window);
        self.point_keyboard();
    }

    /// Off the screen, until it is asked for again: it comes back at `foot`.
    pub(super) fn put_away(&self, foot: NSPoint) {
        self.last_foot.set(Some(foot));
        self.is_put_away.set(true);
        fade_out(&self.window);
    }

    pub(super) fn come_back(&self, mtm: MainThreadMarker) {
        if self.is_put_away.replace(false) {
            self.show(mtm);
        }
    }

    pub(super) const fn window(&self) -> &Retained<NSWindow> {
        &self.window
    }

    /// What is drawn, on the screens.
    pub(super) fn frame(&self) -> Rect {
        self.frame_at(self.foot())
    }

    /// The same, were it at `foot`.
    pub(super) const fn frame_at(&self, foot: NSPoint) -> Rect {
        rect(standing_at(foot, self.size.get()))
    }

    pub(super) fn foot(&self) -> NSPoint {
        self.last_foot.get().unwrap_or_else(|| {
            let origin = self.window.frame().origin;
            NSPoint::new(origin.x + FOOT.x, origin.y + FOOT.y)
        })
    }

    /// Fits what the page shows. The first time, there is a page to see: the bar appears.
    pub(super) fn fit(&self, size: NSSize, mtm: MainThreadMarker) {
        let size = with_a_middle(size);
        if size != self.size.replace(size) {
            self.dock.place(standing_at(FOOT, size));
            self.show_page();
        }
        if !self.window.isVisible() && !self.is_put_away.get() {
            self.show(mtm);
        }
    }

    pub(super) fn fit_card(&self, in_page: Option<Rect>) {
        let card = in_page.map(from_page);
        let before = self.card_frame.replace(card);
        if let Some(card) = card {
            self.card.place(ns_rect(card));
        }
        if before.is_some() != card.is_some() {
            self.card.set_shown(card.is_some());
        }
        self.show_page();
    }

    fn show_page(&self) {
        let dock = standing_at(FOOT, self.size.get());
        let shown = Shape::Notched.outline(dock);
        shown.appendBezierPath(&around_orb(dock));
        if let Some(card) = self.card_frame.get() {
            shown.appendBezierPath(&CARD.outline(ns_rect(card)));
        }
        keep_only(&self.page, &shown);
    }

    pub(super) fn move_to(&self, foot: NSPoint) {
        self.window.setFrame_display(window_frame(foot), true);
    }

    /// A bar left on a screen that was unplugged can't be seen, nor dragged back.
    pub(super) fn bring_back_in_view(&self, mtm: MainThreadMarker) {
        if !is_in_view(self.frame(), mtm) {
            self.move_to(resting_foot(mtm));
        }
    }

    pub(super) fn take_keyboard(&self, takes: bool) {
        let took = let_bar_take_keyboard(takes);
        if takes == took || !self.window.isVisible() {
            return;
        }
        self.point_keyboard();
        if took {
            // Hands the keyboard back to the app below.
            self.window.resignKeyWindow();
            self.window.orderFrontRegardless();
        }
    }

    /// At the page, while it has something to type in.
    fn point_keyboard(&self) {
        if self.window.canBecomeKeyWindow() {
            self.window.makeFirstResponder(Some(&self.web_view));
            self.window.makeKeyWindow();
        } else {
            self.window.makeFirstResponder(None);
        }
    }

    /// Above menus while it is alone. Open, it stays under the menus and the alerts of the system.
    pub(super) fn set_open(&self, is_open: bool) {
        self.window.setLevel(if is_open {
            NSFloatingWindowLevel
        } else {
            NSStatusWindowLevel
        });
    }
}

fn resting_foot(mtm: MainThreadMarker) -> NSPoint {
    let foot = bottom_middle(mtm);
    NSPoint::new(foot.x, foot.y + MARGIN)
}

const fn standing_at(foot: NSPoint, size: NSSize) -> NSRect {
    NSRect::new(NSPoint::new(foot.x - size.width / 2.0, foot.y), size)
}

/// On a whole point: half a point would blur the text of the page.
fn with_a_middle(size: NSSize) -> NSSize {
    NSSize::new((size.width / 2.0).ceil() * 2.0, size.height)
}

const fn window_size() -> NSSize {
    NSSize::new(
        MARGIN.mul_add(2.0, ROOM.width),
        MARGIN.mul_add(2.0, ROOM.height),
    )
}

/// Of the bar, with its glass at `foot`.
pub(super) const fn window_frame(foot: NSPoint) -> NSRect {
    NSRect::new(
        NSPoint::new(foot.x - FOOT.x, foot.y - FOOT.y),
        window_size(),
    )
}

/// Its middle is on the top edge of the dock.
fn around_orb(dock: NSRect) -> Retained<NSBezierPath> {
    let orb = NSPoint::new(FOOT.x - ORB_REACH, dock.max().y - ORB_REACH);
    let across = NSSize::new(ORB_REACH * 2.0, ORB_REACH * 2.0);
    NSBezierPath::bezierPathWithOvalInRect(NSRect::new(orb, across))
}

/// A page counts down from its top, and a window up from its bottom.
fn from_page(frame: Rect) -> Rect {
    moved(frame, 0.0, window_size().height - frame.max_y() - frame.y)
}

/// As big as the window, whatever is shown of it.
fn holding(web_view: &NSView, mtm: MainThreadMarker) -> Retained<NSView> {
    let holder = NSView::initWithFrame(NSView::alloc(mtm), sized(window_size()));
    holder.setWantsLayer(true);
    web_view.setAutoresizingMask(NSAutoresizingMaskOptions::ViewNotSizable);
    web_view.setFrame(holder.bounds());
    holder.addSubview(web_view);
    holder
}

/// WebKit only looks for the pointer in the window that has the keyboard, which the bar leaves to
/// others.
fn light_under_pointer(web_view: &NSView) {
    let options = NSTrackingAreaOptions::ActiveAlways
        | NSTrackingAreaOptions::InVisibleRect
        | NSTrackingAreaOptions::MouseEnteredAndExited
        | NSTrackingAreaOptions::MouseMoved;
    // SAFETY: The page answers to the pointer as any view does, and owns the area.
    let area = unsafe {
        NSTrackingArea::initWithRect_options_owner_userInfo(
            NSTrackingArea::alloc(),
            NSRect::ZERO,
            options,
            Some(web_view),
            None,
        )
    };
    web_view.addTrackingArea(&area);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_card_is_as_far_from_the_top_as_in_the_page() {
        let in_page = Rect {
            x: 124.0,
            y: 100.0,
            width: 360.0,
            height: 80.0,
        };
        let card = from_page(in_page);
        assert!((window_size().height - card.max_y() - in_page.y).abs() < f64::EPSILON);
        assert!((card.x - in_page.x).abs() < f64::EPSILON);
    }
}
