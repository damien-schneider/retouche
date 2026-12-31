use std::ptr::NonNull;

use block2::RcBlock;
use objc2::rc::Retained;
use objc2::runtime::NSObjectProtocol;
use objc2::{MainThreadMarker, MainThreadOnly, msg_send, sel};
use objc2_app_kit::{
    NSAppearance, NSAppearanceNameAqua, NSAppearanceNameDarkAqua, NSColor, NSGlassEffectView,
    NSView,
};
use objc2_foundation::{NSArray, NSRect};

/// Of a card.
pub(in crate::surface) const CORNER_RADIUS: f64 = 22.0;
/// How white, and how opaque. Over the worst page, a white one in dark mode and a black one in light
/// mode, the bar still reads at 4.5:1 with lines of text right behind its own.
const DARK_TINT: (f64, f64) = (0.06, 0.65);
const LIGHT_TINT: (f64, f64) = (1.0, 0.5);

/// With `content` inside it: there, macOS bounces it with the glass that holds it.
pub(in crate::surface) fn glass_holding(
    content: &NSView,
    frame: NSRect,
    mtm: MainThreadMarker,
) -> Retained<NSGlassEffectView> {
    let glass = plain_glass(frame, mtm);
    glass.setContentView(Some(content));
    answer_pointer(&glass);
    glass
}

/// The window must be an `ActivePanel`. In any other, macOS draws the glass as a gray blur.
pub(super) fn plain_glass(frame: NSRect, mtm: MainThreadMarker) -> Retained<NSGlassEffectView> {
    let glass = NSGlassEffectView::initWithFrame(NSGlassEffectView::alloc(mtm), frame);
    glass.setCornerRadius(CORNER_RADIUS);
    glass.setTintColor(Some(&tint()));
    glass
}

/// Follows light and dark, as one plain color would not.
fn tint() -> Retained<NSColor> {
    let dark = NSColor::colorWithWhite_alpha(DARK_TINT.0, DARK_TINT.1);
    let light = NSColor::colorWithWhite_alpha(LIGHT_TINT.0, LIGHT_TINT.1);
    let tint = RcBlock::new(move |appearance: NonNull<NSAppearance>| {
        // SAFETY: AppKit passes an appearance that lives for the whole block.
        let is_dark = is_dark(unsafe { appearance.as_ref() });
        NonNull::from(if is_dark { &*dark } else { &*light })
    });
    // SAFETY: The block owns both colors, and AppKit keeps the block with the color it makes.
    unsafe { NSColor::colorWithName_dynamicProvider(None, &tint) }
}

fn is_dark(appearance: &NSAppearance) -> bool {
    // SAFETY: The constants are set for as long as the framework is loaded.
    let (light, dark) = unsafe { (NSAppearanceNameAqua, NSAppearanceNameDarkAqua) };
    appearance
        .bestMatchFromAppearancesWithNames(&NSArray::from_slice(&[light, dark]))
        .is_some_and(|closest| *closest == *dark)
}

/// New in macOS 27: glass that holds controls answers a click with a slight bounce.
fn answer_pointer(glass: &NSGlassEffectView) {
    if glass.respondsToSelector(sel!(setEffectIsInteractive:)) {
        // SAFETY: It answers to it, and takes a BOOL.
        let () = unsafe { msg_send![glass, setEffectIsInteractive: true] };
    }
}
