use objc2_app_kit::{NSBezierPath, NSView};
use objc2_quartz_core::CAShapeLayer;

/// Shows `kept` of a view, and lets the clicks through everywhere else, which a page without a
/// background does not do by itself.
pub(in crate::surface) fn keep_only(view: &NSView, kept: &NSBezierPath) {
    let mask = CAShapeLayer::layer();
    mask.setFrame(view.bounds());
    mask.setPath(Some(&kept.CGPath()));
    if let Some(layer) = view.layer() {
        // SAFETY: The mask was just made: no other layer has it.
        unsafe { layer.setMask(Some(&mask)) };
    }
}
