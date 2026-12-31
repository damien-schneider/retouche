use objc2_foundation::NSSize;
use retouche_core::geometry::Rect;

/// Of System Settings, left of the list. It never changes: only the height of the window does.
const SIDEBAR_WIDTH: f64 = 232.0;
const GAP: f64 = 12.0;

/// Under the list, which is right of the sidebar. A window that leaves no room below gets it over
/// its bottom edge, where the list is seldom long enough to reach. Both count up from the bottom of
/// the main display.
pub(super) fn beside_list(settings: Rect, screen: Rect, card: NSSize) -> Rect {
    let list_width = settings.width - SIDEBAR_WIDTH;
    let below = settings.y - GAP - card.height;
    let place = Rect {
        x: (list_width - card.width).mul_add(0.5, settings.x + SIDEBAR_WIDTH),
        y: if below >= screen.y {
            below
        } else {
            settings.y.max(screen.y) + GAP
        },
        width: card.width,
        height: card.height,
    };
    place.brought_inside(screen)
}

#[cfg(test)]
mod tests {
    use super::*;

    const SCREEN: Rect = Rect {
        x: 0.0,
        y: 0.0,
        width: 2056.0,
        height: 1290.0,
    };
    const CARD: NSSize = NSSize::new(392.0, 60.0);

    const fn settings(x: f64, y: f64, height: f64) -> Rect {
        Rect {
            x,
            y,
            width: 740.0,
            height,
        }
    }

    #[test]
    fn it_goes_under_the_list() {
        let place = beside_list(settings(100.0, 500.0, 600.0), SCREEN, CARD);

        assert_eq!((place.x, place.y), (390.0, 428.0));
        assert_eq!((place.width, place.height), (392.0, 60.0));
    }

    #[test]
    fn a_window_as_tall_as_the_screen_gets_it_over_its_bottom_edge() {
        let place = beside_list(settings(153.0, 0.0, 1290.0), SCREEN, CARD);

        assert_eq!((place.x, place.y), (443.0, 12.0));
    }

    #[test]
    fn it_stays_above_the_dock() {
        let above_dock = Rect {
            y: 80.0,
            height: 1210.0,
            ..SCREEN
        };

        let place = beside_list(settings(153.0, 0.0, 1290.0), above_dock, CARD);

        assert_eq!(place.y, 92.0);
    }

    #[test]
    fn it_stays_on_the_screen_when_the_window_leaves_it() {
        let place = beside_list(settings(1700.0, 500.0, 600.0), SCREEN, CARD);

        assert_eq!(place.x, 2056.0 - 392.0);
    }
}
