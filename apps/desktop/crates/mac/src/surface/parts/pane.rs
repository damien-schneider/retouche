use objc2::rc::Retained;
use objc2::{MainThreadMarker, MainThreadOnly};
use objc2_app_kit::{NSAnimatablePropertyContainer, NSBezierPath, NSGlassEffectView, NSView};
use objc2_foundation::NSRect;

use super::edge::{draw_edge, empty_edge};
use super::glass::plain_glass;
use super::mask::keep_only;
use super::motion::Motion;
use super::shape::Shape;

/// A piece of glass, and the edge that tells it from a page as white as it is.
#[derive(Debug)]
pub(in crate::surface) struct Pane {
    view: Retained<NSView>,
    edge: Retained<NSView>,
    /// As big as the view: a notch is cut in it, as the system only makes rounded glass.
    cut: Retained<NSView>,
    glass: Retained<NSGlassEffectView>,
    shape: Shape,
}

impl Pane {
    /// Nothing is seen of it until it is placed, anywhere in `room`.
    pub(in crate::surface) fn new(shape: Shape, room: NSRect, mtm: MainThreadMarker) -> Self {
        let view = NSView::initWithFrame(NSView::alloc(mtm), room);
        let edge = empty_edge(mtm);
        let cut = NSView::initWithFrame(NSView::alloc(mtm), room);
        cut.setWantsLayer(true);
        let glass = plain_glass(NSRect::ZERO, mtm);
        cut.addSubview(&glass);
        view.addSubview(&edge);
        view.addSubview(&cut);
        Self {
            view,
            edge,
            cut,
            glass,
            shape,
        }
    }

    pub(in crate::surface) const fn view(&self) -> &Retained<NSView> {
        &self.view
    }

    pub(in crate::surface) fn place(&self, frame: NSRect) {
        self.glass.setFrame(frame);
        self.glass.setCornerRadius(self.shape.corner_radius(frame));
        draw_edge(&self.edge, self.shape.outline(frame));
        if let Some(hole) = self.shape.hole(frame) {
            keep_only(&self.cut, &all_but(&hole, self.cut.bounds()));
        }
    }

    pub(in crate::surface) fn set_shown(&self, is_shown: bool) {
        let view = self.view.clone();
        let opacity = if is_shown { 1.0 } else { 0.0 };
        Motion::Fitting.animate(move || view.animator().setAlphaValue(opacity), || {});
    }
}

/// The hole turns the other way round, so that nothing fills it.
fn all_but(hole: &NSBezierPath, room: NSRect) -> Retained<NSBezierPath> {
    let kept = NSBezierPath::bezierPathWithRect(room);
    kept.appendBezierPath(hole);
    kept
}
