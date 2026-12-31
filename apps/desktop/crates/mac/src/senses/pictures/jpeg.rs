use objc2_core_foundation::{CFDictionary, CFMutableData, CFNumber, CFString};
use objc2_core_graphics::CGImage;
use objc2_image_io::{
    CGImageDestination, kCGImageDestinationImageMaxPixelSize,
    kCGImageDestinationLossyCompressionQuality,
};

/// Wide enough to read a page, and what an agent's model scales a picture down to anyway.
const MAX_PIXELS: usize = 1600;
const QUALITY: f64 = 0.75;

pub(super) fn jpeg(image: &CGImage) -> Option<Vec<u8>> {
    let data = CFMutableData::new(None, 0)?;
    let longest_side = CGImage::width(Some(image)).max(CGImage::height(Some(image)));
    // ImageIO also scales a smaller picture up to the size it is given.
    let pixels = i32::try_from(longest_side.min(MAX_PIXELS)).ok()?;
    // SAFETY: Each option has a number, as its documentation asks.
    let is_written = unsafe {
        let options = CFDictionary::from_slices(
            &[
                kCGImageDestinationImageMaxPixelSize,
                kCGImageDestinationLossyCompressionQuality,
            ],
            &[&*CFNumber::new_i32(pixels), &*CFNumber::new_f64(QUALITY)],
        );
        let kind = CFString::from_static_str("public.jpeg");
        let file = CGImageDestination::with_data(&data, &kind, 1, None)?;
        file.add_image(image, Some(options.as_opaque()));
        file.finalize()
    };
    is_written.then(|| data.to_vec())
}
