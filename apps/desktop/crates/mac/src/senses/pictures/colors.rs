use std::ffi::c_void;

use objc2_core_foundation::{CGPoint, CGRect, CGSize};
use objc2_core_graphics::{
    CGBitmapContextCreate, CGColorSpace, CGContext, CGImage, CGImageAlphaInfo,
    CGInterpolationQuality, kCGColorSpaceSRGB,
};
use retouche_core::pictures::main_colors;

/// Pixels looked at on each side: enough for thin letters, and quick for a whole panel.
const MAX_SIDE: usize = 256;
const PIXEL_BYTES: usize = 4;

/// Empty when Core Graphics refuses.
pub(super) fn colors_of(image: &CGImage) -> Vec<String> {
    let pixels = small_copy(image).unwrap_or_default();
    main_colors(
        pixels
            .as_chunks::<PIXEL_BYTES>()
            .0
            .iter()
            .map(|[red, green, blue, _]| [*red, *green, *blue]),
    )
}

/// Red, green, blue and nothing, for each pixel of a copy that skips the others.
#[expect(
    clippy::cast_precision_loss,
    reason = "a picture is some thousand pixels wide"
)]
fn small_copy(image: &CGImage) -> Option<Vec<u8>> {
    let width = CGImage::width(Some(image)).clamp(1, MAX_SIDE);
    let height = CGImage::height(Some(image)).clamp(1, MAX_SIDE);
    let mut pixels = vec![0_u8; width * height * PIXEL_BYTES];
    // SAFETY: The constant is set for as long as the framework is loaded.
    let space = CGColorSpace::with_name(Some(unsafe { kCGColorSpaceSRGB }))?;
    // SAFETY: `pixels` has the size told, and outlives the context.
    let context = unsafe {
        CGBitmapContextCreate(
            pixels.as_mut_ptr().cast::<c_void>(),
            width,
            height,
            8,
            width * PIXEL_BYTES,
            Some(&space),
            CGImageAlphaInfo::NoneSkipLast.0,
        )
    }?;
    // Blended with their neighbors, the pixels would have colors nobody sees.
    CGContext::set_interpolation_quality(Some(&context), CGInterpolationQuality::None);
    let whole = CGRect::new(CGPoint::ZERO, CGSize::new(width as f64, height as f64));
    CGContext::draw_image(Some(&context), whole, Some(image));
    drop(context);
    Some(pixels)
}
