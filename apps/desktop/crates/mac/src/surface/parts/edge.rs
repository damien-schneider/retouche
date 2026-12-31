use block2::RcBlock;
use objc2::rc::Retained;
use objc2::runtime::Bool;
use objc2::{MainThreadMarker, MainThreadOnly};
use objc2_app_kit::{
    NSAffineTransformNSAppKitAdditions, NSBezierPath, NSColor, NSImage, NSShadow, NSView,
    NSWindingRule,
};
use objc2_foundation::{NSAffineTransform, NSRect, NSSize};
use objc2_quartz_core::CALayer;

use super::placement::{grown, ns_rect, rect};

/// How far the shadows go past the glass.
const REACH: f64 = 18.0;
/// Of the finest screens of a Mac. Coarser ones scale the picture down.
const PIXELS_PER_POINT: f64 = 2.0;

/// One pixel wide on those screens, and the only thing that tells white glass from a white page.
const HAIRLINE: f64 = 0.5;
const HAIRLINE_OPACITY: f64 = 0.24;
/// How far down, how blurred, how opaque: one that touches the page, one that lifts off it.
const SHADOWS: [(f64, f64, f64); 2] = [(1.0, 2.0, 0.1), (4.0, 12.0, 0.12)];

/// A hairline and soft shadows around a glass, never under it, where they would gray it.
pub(super) fn empty_edge(mtm: MainThreadMarker) -> Retained<NSView> {
    let edge = NSView::initWithFrame(NSView::alloc(mtm), NSRect::ZERO);
    let layer = CALayer::layer();
    layer.setContentsScale(PIXELS_PER_POINT);
    edge.setLayer(Some(&layer));
    edge.setWantsLayer(true);
    edge
}

/// Around `outline`, in the view that holds the edge.
pub(super) fn draw_edge(edge: &NSView, outline: Retained<NSBezierPath>) {
    let frame = ns_rect(grown(rect(outline.bounds()), REACH));
    let picture = picture(frame, outline);
    let contents = picture.layerContentsForContentsScale(PIXELS_PER_POINT);
    if let Some(layer) = edge.layer() {
        // SAFETY: AppKit made it to be the contents of a layer.
        unsafe { layer.setContents(Some(&contents)) };
    }
    edge.setFrame(frame);
}

fn picture(frame: NSRect, outline: Retained<NSBezierPath>) -> Retained<NSImage> {
    let draw = RcBlock::new(move |_: NSRect| {
        let into_picture = NSAffineTransform::transform();
        into_picture.translateXBy_yBy(-frame.origin.x, -frame.origin.y);
        into_picture.concat();
        draw_around(&outline, frame);
        Bool::YES
    });
    NSImage::imageWithSize_flipped_drawingHandler(frame.size, false, &draw)
}

fn draw_around(outline: &NSBezierPath, frame: NSRect) {
    let around = NSBezierPath::bezierPathWithRect(frame);
    around.appendBezierPath(outline);
    around.setWindingRule(NSWindingRule::EvenOdd);
    around.addClip();
    for (down, blur, opacity) in SHADOWS {
        cast_shadow(outline, down, blur, opacity);
    }
    // The shadow of the last shape would fall from the hairline too.
    NSShadow::new().set();
    NSColor::colorWithWhite_alpha(0.0, HAIRLINE_OPACITY).setStroke();
    // Half of it is under the glass, where nothing is drawn.
    outline.setLineWidth(HAIRLINE * 2.0);
    outline.stroke();
}

fn cast_shadow(outline: &NSBezierPath, down: f64, blur: f64, opacity: f64) {
    let shadow = NSShadow::new();
    shadow.setShadowOffset(NSSize::new(0.0, -down));
    shadow.setShadowBlurRadius(blur);
    shadow.setShadowColor(Some(&NSColor::colorWithWhite_alpha(0.0, opacity)));
    shadow.set();
    NSColor::blackColor().setFill();
    outline.fill();
}
