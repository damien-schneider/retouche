mod capture;
mod colors;
mod jpeg;

use objc2_core_foundation::{CFRetained, CGPoint, CGRect, CGSize};
use objc2_core_graphics::CGImage;
use retouche_core::geometry::Rect;
use retouche_core::pictures::ScreenPictures;

use capture::DisplayPicture;
use colors::colors_of;
use jpeg::jpeg;

const FILLS_DISPLAY_FROM: f64 = 0.9;

/// `None` when macOS refuses, or when the window is off every display.
pub(super) fn screen_pictures(window: Rect, element: Option<Rect>) -> Option<ScreenPictures> {
    pictures_in(&display_showing(window)?, window, element)
}

/// `None` as above.
pub(super) fn window_picture(window: Rect) -> Option<Vec<u8>> {
    let display = display_showing(window)?;
    let (cropped, _) = cut_out(window, &display)?;
    jpeg(&cropped)
}

fn display_showing(window: Rect) -> Option<DisplayPicture> {
    DisplayPicture::showing_most_of(window)
        .inspect_err(|error| tracing::error!(%error, "no picture of the screen"))
        .ok()?
}

/// The part of `area` the display shows, and where that is.
fn cut_out(area: Rect, display: &DisplayPicture) -> Option<(CFRetained<CGImage>, Rect)> {
    let shown = area.intersection(display.frame)?;
    let pixels = pixels_of(shown, display);
    let cropped = CGImage::with_image_in_rect(Some(&display.image), pixels)?;
    Some((cropped, shown))
}

fn pictures_in(
    display: &DisplayPicture,
    window: Rect,
    element: Option<Rect>,
) -> Option<ScreenPictures> {
    let (cropped, window) = cut_out(window, display)?;
    let fills_display = window.area() >= display.frame.area() * FILLS_DISPLAY_FROM;
    let element = element.and_then(|element| cut_out(element.intersection(window)?, display));
    Some(ScreenPictures {
        colors: element.map_or_else(Vec::new, |(element, _)| colors_of(&element)),
        window: jpeg(&cropped)?,
        window_frame: window,
        screen: if fills_display {
            None
        } else {
            jpeg(&display.image)
        },
    })
}

#[expect(
    clippy::cast_precision_loss,
    reason = "a picture is some thousand pixels wide"
)]
fn pixels_of(window: Rect, display: &DisplayPicture) -> CGRect {
    let scale = CGImage::width(Some(&display.image)) as f64 / display.frame.width;
    CGRect::new(
        CGPoint::new(
            (window.x - display.frame.x) * scale,
            (window.y - display.frame.y) * scale,
        ),
        CGSize::new(window.width * scale, window.height * scale),
    )
}

#[cfg(test)]
mod tests {
    use objc2_core_foundation::CFData;
    use objc2_core_graphics::{
        CGBitmapContextCreate, CGBitmapContextCreateImage, CGColorSpace, CGContext,
        CGImageAlphaInfo,
    };
    use objc2_image_io::CGImageSource;

    use super::*;

    /// At two pixels a point, as most screens of a Mac.
    fn display_picture() -> DisplayPicture {
        let gray = CGColorSpace::new_device_rgb().unwrap();
        // SAFETY: With no memory of ours, the context brings its own.
        let context = unsafe {
            CGBitmapContextCreate(
                std::ptr::null_mut(),
                2880,
                1800,
                8,
                0,
                Some(&gray),
                CGImageAlphaInfo::PremultipliedLast.0,
            )
        };
        let context = context.as_deref();
        // An orange button from (100, 50) to (200, 90), counted from the bottom as here.
        CGContext::set_rgb_fill_color(context, 1.0, 105.0 / 255.0, 0.0, 1.0);
        let button = CGRect::new(CGPoint::new(200.0, 1620.0), CGSize::new(200.0, 80.0));
        CGContext::fill_rect(context, button);
        DisplayPicture {
            frame: Rect {
                x: 1440.0,
                y: 0.0,
                width: 1440.0,
                height: 900.0,
            },
            image: CGBitmapContextCreateImage(context).unwrap(),
        }
    }

    #[test]
    fn the_colors_are_those_of_the_element_and_of_nothing_around_it() {
        let window = Rect {
            x: 1440.0,
            y: 0.0,
            width: 400.0,
            height: 300.0,
        };
        let button = Rect {
            x: 1540.0,
            y: 50.0,
            width: 100.0,
            height: 40.0,
        };
        let colors_at = |element| {
            pictures_in(&display_picture(), window, element)
                .unwrap()
                .colors
        };
        assert_eq!(colors_at(Some(button)), ["#ff6900"]);
        assert_eq!(colors_at(None), [""; 0]);
        // Scrolled out of its window.
        assert_eq!(colors_at(Some(Rect { x: 0.0, ..button })), [""; 0]);
    }

    fn size_of(picture: &[u8]) -> (usize, usize) {
        let data = CFData::from_bytes(picture);
        // SAFETY: No options are given.
        let image = unsafe {
            let source = CGImageSource::with_data(&data, None).unwrap();
            assert_eq!(source.r#type().unwrap().to_string(), "public.jpeg");
            source.image_at_index(0, None)
        };
        let image: Option<CFRetained<CGImage>> = image;
        (
            CGImage::width(image.as_deref()),
            CGImage::height(image.as_deref()),
        )
    }

    #[test]
    fn a_window_is_cut_out_of_its_display_which_comes_whole_with_it() {
        let window = Rect {
            x: 1540.0,
            y: 100.0,
            width: 400.0,
            height: 300.0,
        };

        let pictures = pictures_in(&display_picture(), window, None).unwrap();

        assert_eq!(size_of(&pictures.window), (800, 600));
        assert_eq!(size_of(&pictures.screen.unwrap()), (1600, 1000));
        assert_eq!(pictures.window_frame, window);
    }

    #[test]
    fn a_window_that_goes_off_the_display_is_cut_at_its_edge() {
        let window = Rect {
            x: 1240.0,
            y: 100.0,
            width: 400.0,
            height: 300.0,
        };

        let pictures = pictures_in(&display_picture(), window, None).unwrap();

        assert_eq!(size_of(&pictures.window), (400, 600));
        assert_eq!(pictures.window_frame.x.to_bits(), 1440.0_f64.to_bits());
    }

    #[test]
    fn a_window_that_fills_the_display_is_one_picture() {
        let window = Rect {
            x: 1440.0,
            y: 25.0,
            width: 1440.0,
            height: 875.0,
        };

        let pictures = pictures_in(&display_picture(), window, None).unwrap();

        assert_eq!(pictures.screen, None);
        assert_eq!(size_of(&pictures.window).0, 1600);
    }
}
