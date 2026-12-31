use std::cell::{Cell, OnceCell};
use std::rc::Rc;

use block2::RcBlock;
use objc2::rc::Retained;
use objc2::{MainThreadMarker, MainThreadOnly};
use objc2_app_kit::{
    NSAnimatablePropertyContainer, NSAppearanceCustomization, NSAutoresizingMaskOptions, NSColor,
    NSFloatingWindowLevel, NSView, NSWindow, NSWindowButton, NSWindowDidResizeNotification,
    NSWindowOrderingMode, NSWindowTitleVisibility, NSWindowToolbarStyle,
    NSWindowWillMiniaturizeNotification,
};
use objc2_foundation::{NSPoint, NSRect, NSSize};
use objc2_quartz_core::{CATransaction, kCACornerCurveContinuous};
use retouche_core::geometry::Rect;

use super::HostedPage;
use super::bar::{Bar, window_frame};
use super::parts::motion::{Motion, appear, fade_out, keep_shadow_around};
use super::parts::panel::{ReadingPanel, TITLED, become_panel};
use super::parts::placement::{moved, ns_rect, on_each, rect, sized, whole_on_screen};
use super::toolbar::{TranscriptAction, TranscriptButtons};

/// Under the bar.
const BAR_MARGIN: f64 = 14.0;
/// The one macOS gives a window with a toolbar, for the time it grows.
const CORNER_RADIUS: f64 = 26.0;
const SMALLEST: NSSize = NSSize::new(720.0, 400.0);
const USUAL: NSSize = NSSize::new(880.0, 600.0);

/// What an agent sees, in a window that grows out from behind the bar. The bar then stands in it, and
/// they move as one.
#[derive(Debug)]
pub(super) struct Transcript {
    window: Retained<NSWindow>,
    surface: Retained<NSView>,
    web_view: Retained<NSView>,
    /// Its toolbar does not keep them.
    buttons: OnceCell<Retained<TranscriptButtons>>,
    /// Asked again when an animation ends: the person may have changed their mind meanwhile.
    is_open: Rc<Cell<bool>>,
    size: Cell<NSSize>,
    /// How wide the page draws the list of recordings.
    list_width: Cell<f64>,
    /// Where closing takes the bar back to. `None` once the person drags it.
    foot_before: Cell<Option<NSPoint>>,
}

impl Transcript {
    pub(super) fn new(page: &HostedPage, size: Option<NSSize>, mtm: MainThreadMarker) -> Self {
        let size = size.unwrap_or(USUAL);
        let window = become_panel::<ReadingPanel>(page, TITLED);
        window.setLevel(NSFloatingWindowLevel);
        window.setContentMinSize(SMALLEST);
        clear_title_bar(&window);
        window.setAlphaValue(0.0);
        // Laid out before it is seen, the page tells how wide its list is.
        page.web_view.setFrame(sized(size));
        let surface = surface_holding(&page.web_view, mtm);
        if let Some(content) = window.contentView() {
            content.addSubview(&surface);
        }
        Self {
            window,
            surface,
            web_view: page.web_view.clone(),
            buttons: OnceCell::new(),
            is_open: Rc::new(Cell::new(false)),
            size: Cell::new(size),
            list_width: Cell::new(0.0),
            foot_before: Cell::new(None),
        }
    }

    pub(super) fn is_open(&self) -> bool {
        self.is_open.get()
    }

    /// `None` while it is closed.
    pub(super) fn frame(&self) -> Option<Rect> {
        self.is_open().then(|| rect(self.window.frame()))
    }

    pub(super) const fn size(&self) -> NSSize {
        self.size.get()
    }

    pub(super) fn on_action(
        &self,
        then: impl Fn(TranscriptAction) + 'static,
        mtm: MainThreadMarker,
    ) {
        let buttons = self
            .buttons
            .get_or_init(|| TranscriptButtons::new(then, mtm));
        self.window.setToolbar(Some(&buttons.toolbar()));
    }

    pub(super) fn let_conversation_start(&self, can: bool) {
        if let (Some(buttons), Some(toolbar)) = (self.buttons.get(), self.window.toolbar()) {
            buttons.let_conversation_start(can, &toolbar);
        }
    }

    pub(super) fn on_resized(&self, then: impl Fn() + 'static) {
        // SAFETY: A constant of AppKit.
        let resized = unsafe { NSWindowDidResizeNotification };
        on_each(resized, Some(&self.window), then);
    }

    pub(super) fn on_minimized(&self, then: impl Fn() + 'static) {
        // SAFETY: A constant of AppKit.
        let minimized = unsafe { NSWindowWillMiniaturizeNotification };
        on_each(minimized, Some(&self.window), then);
    }

    pub(super) fn open(&self, bar: &Bar, mtm: MainThreadMarker) {
        let start = self.foot_before.get().unwrap_or_else(|| bar.foot());
        self.foot_before.set(Some(start));
        let place = self.place_around(start, bar, mtm);
        self.is_open.set(true);
        bar.set_open(true);
        self.window.setFrame_display(ns_rect(place), false);
        self.uncover(moved(bar.frame(), -place.x, -place.y), place);
        hide_buttons(&self.window);
        self.window
            .orderWindow_relativeTo(NSWindowOrderingMode::Below, bar.window().windowNumber());
        self.window.makeKeyWindow();
        // Else it would grow from where it last was on the screen.
        CATransaction::flush();
        appear(&self.window, Motion::Appearing);
        self.grow_to(place, bar);
    }

    /// Back into the bar.
    pub(super) fn close(&self, bar: &Bar) {
        if !self.is_open() {
            return;
        }
        let back = self.foot_before.get().unwrap_or_else(|| bar.foot());
        self.let_go_of(bar);
        self.window
            .orderWindow_relativeTo(NSWindowOrderingMode::Below, bar.window().windowNumber());
        self.shrink_into(back, bar);
    }

    /// Off the screen from where it is, as the bar does.
    pub(super) fn leave(&self, bar: &Bar) {
        if self.is_open() {
            self.let_go_of(bar);
            fade_out(&self.window);
        }
    }

    fn let_go_of(&self, bar: &Bar) {
        self.is_open.set(false);
        self.window.removeChildWindow(bar.window());
        bar.set_open(false);
    }

    /// Keeps it whole on its screen, wherever the bar is.
    pub(super) fn fit_on_screen(&self, bar: &Bar, mtm: MainThreadMarker) {
        if self.is_open() {
            let place = self.place_around(bar.foot(), bar, mtm);
            self.window.setFrame_display(ns_rect(place), true);
            self.lay_out(bar);
        }
    }

    pub(super) const fn way_back(&self) -> Option<NSPoint> {
        self.foot_before.get()
    }

    pub(super) fn forget_way_back(&self) {
        self.foot_before.set(None);
    }

    /// Dragged by an edge, it moves too, but the person did not take it elsewhere.
    pub(super) fn is_resized(&self) -> bool {
        self.window.inLiveResize()
    }

    pub(super) fn set_list_width(&self, width: f64, bar: &Bar) {
        self.list_width.set(width);
        self.lay_out(bar);
    }

    /// Fits its page and the bar in what it now is. While it opens, both are already on their way.
    pub(super) fn lay_out(&self, bar: &Bar) {
        if !self.is_open() || bar.window().parentWindow().is_none() {
            return;
        }
        let place = rect(self.window.frame());
        self.size.set(NSSize::new(place.width, place.height));
        self.uncover(at_origin(place), place);
        bar.move_to(foot_in(place, self.list_width.get()));
    }

    /// Shows what `part` of the window uncovers of a page that is as big as `place`.
    fn uncover(&self, part: Rect, place: Rect) {
        paint(&self.surface);
        self.surface.setFrame(ns_rect(part));
        self.web_view
            .setFrame(ns_rect(moved(at_origin(place), -part.x, -part.y)));
    }

    fn place_around(&self, foot: NSPoint, bar: &Bar, mtm: MainThreadMarker) -> Rect {
        let wanted = standing_around(foot, self.size.get(), self.list_width.get());
        whole_on_screen(wanted, bar.frame_at(foot), mtm)
    }

    fn grow_to(&self, place: Rect, bar: &Bar) {
        let (surface, web_view) = (self.surface.clone(), self.web_view.clone());
        let whole = ns_rect(at_origin(place));
        let bar_window = bar.window().clone();
        let bar_frame = window_frame(foot_in(place, self.list_width.get()));
        let (window, bar_after) = (self.window.clone(), bar_window.clone());
        let is_open = Rc::clone(&self.is_open);
        let shadow = keep_shadow_around(&self.window);
        Motion::Opening.animate(
            move || {
                bar_window.animator().setFrame_display(bar_frame, true);
                surface.animator().setFrame(whole);
                web_view.animator().setFrameOrigin(NSPoint::ZERO);
            },
            move || {
                shadow.invalidate();
                window.invalidateShadow();
                if is_open.get() && bar_after.parentWindow().is_none() {
                    // From here on, they move as one.
                    // SAFETY: Neither is a child of the other yet.
                    unsafe {
                        window.addChildWindow_ordered(&bar_after, NSWindowOrderingMode::Above);
                    };
                    show_buttons(&window);
                }
            },
        );
    }

    fn shrink_into(&self, back: NSPoint, bar: &Bar) {
        let place = self.window.frame().origin;
        let into = moved(bar.frame_at(back), -place.x, -place.y);
        let (surface, web_view) = (self.surface.clone(), self.web_view.clone());
        let bar_window = bar.window().clone();
        let bar_frame = window_frame(back);
        let window = self.window.clone();
        hide_buttons(&self.window);
        let is_open = Rc::clone(&self.is_open);
        let shadow = keep_shadow_around(&self.window);
        Motion::Opening.animate(
            move || {
                bar_window.animator().setFrame_display(bar_frame, true);
                surface.animator().setFrame(ns_rect(into));
                web_view
                    .animator()
                    .setFrameOrigin(NSPoint::new(-into.x, -into.y));
            },
            move || {
                shadow.invalidate();
                if !is_open.get() {
                    fade_out(&window);
                }
            },
        );
    }
}

/// Where the bar stands in `place`: under the middle of what is read, clear of the list.
fn foot_in(place: Rect, list_width: f64) -> NSPoint {
    NSPoint::new(
        f64::midpoint(place.x + list_width, place.max_x()).round(),
        place.y + BAR_MARGIN,
    )
}

/// The other way around: the place in which the bar stands at `foot`.
fn standing_around(foot: NSPoint, size: NSSize, list_width: f64) -> Rect {
    let wanted = Rect {
        x: 0.0,
        y: 0.0,
        width: size.width,
        height: size.height,
    };
    let stands = foot_in(wanted, list_width);
    moved(wanted, foot.x - stands.x, foot.y - stands.y)
}

const fn at_origin(frame: Rect) -> Rect {
    Rect {
        x: 0.0,
        y: 0.0,
        ..frame
    }
}

fn title_bar_of(window: &NSWindow) -> Option<Retained<NSView>> {
    let button = window.standardWindowButton(NSWindowButton::CloseButton)?;
    // SAFETY: It outlives its buttons.
    unsafe { button.superview() }
}

/// The buttons of the system have nothing to stand on until the window has grown under them.
fn hide_buttons(window: &NSWindow) {
    if let Some(title_bar) = title_bar_of(window) {
        title_bar.setAlphaValue(0.0);
    }
}

fn show_buttons(window: &NSWindow) {
    if let Some(title_bar) = title_bar_of(window) {
        Motion::Fitting.animate(move || title_bar.animator().setAlphaValue(1.0), || {});
    }
}

/// Nothing of it is seen but its buttons.
fn clear_title_bar(window: &NSWindow) {
    window.setTitlebarAppearsTransparent(true);
    window.setTitleVisibility(NSWindowTitleVisibility::Hidden);
    window.setToolbarStyle(NSWindowToolbarStyle::Unified);
}

/// What shows until the page has drawn a part just uncovered. A layer keeps the color it was given: it
/// does not follow light and dark by itself.
fn paint(surface: &NSView) {
    if let Some(layer) = surface.layer() {
        surface
            .effectiveAppearance()
            .performAsCurrentDrawingAppearance(&RcBlock::new(move || {
                layer.setBackgroundColor(Some(&NSColor::windowBackgroundColor().CGColor()));
            }));
    }
}

fn surface_holding(web_view: &NSView, mtm: MainThreadMarker) -> Retained<NSView> {
    let surface = NSView::initWithFrame(NSView::alloc(mtm), NSRect::ZERO);
    surface.setWantsLayer(true);
    if let Some(layer) = surface.layer() {
        layer.setCornerRadius(CORNER_RADIUS);
        // SAFETY: A constant of QuartzCore.
        layer.setCornerCurve(unsafe { kCACornerCurveContinuous });
        layer.setMasksToBounds(true);
    }
    web_view.setAutoresizingMask(NSAutoresizingMaskOptions::ViewNotSizable);
    surface.addSubview(web_view);
    surface
}

#[cfg(test)]
mod tests {
    use super::*;

    const LIST: f64 = 220.0;

    #[test]
    fn the_bar_stands_under_the_middle_of_what_is_read() {
        let place = Rect {
            x: 100.0,
            y: 50.0,
            width: 1000.0,
            height: 600.0,
        };
        let foot = foot_in(place, LIST);
        let (before, after) = (foot.x - (place.x + LIST), place.max_x() - foot.x);
        assert!((before - after).abs() < f64::EPSILON);
        assert!((foot.y - (place.y + BAR_MARGIN)).abs() < f64::EPSILON);
    }

    #[test]
    fn a_window_that_opens_leaves_the_bar_where_it_is() {
        let foot = NSPoint::new(1028.0, 40.0);
        // An odd width has no middle on a whole point.
        for width in [880.0, 881.0] {
            let place = standing_around(foot, NSSize::new(width, 600.0), LIST);
            assert_eq!(foot_in(place, LIST), foot);
        }
    }
}
