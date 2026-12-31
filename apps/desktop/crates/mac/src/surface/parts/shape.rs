use objc2::rc::Retained;
use objc2_app_kit::NSBezierPath;
use objc2_foundation::{NSPoint, NSRect};

/// Around the orb, 28 points round, whose middle is on the top edge. As in the web version.
const NOTCH_RADIUS: f64 = 36.0;
/// Where the notch meets the top edge.
const FILLET_RADIUS: f64 = 10.0;
/// Past the edge of the glass, whatever is there is cut.
const ABOVE: f64 = 8.0;

/// What a piece of glass looks like, in the view that holds it.
#[derive(Clone, Copy, Debug)]
pub(in crate::surface) enum Shape {
    Rounded(f64),
    /// A capsule with a place for the orb, in the middle of its top edge.
    Notched,
}

impl Shape {
    pub(super) fn corner_radius(self, frame: NSRect) -> f64 {
        match self {
            Self::Rounded(radius) => radius,
            Self::Notched => frame.size.height / 2.0,
        }
    }

    pub(in crate::surface) fn outline(self, frame: NSRect) -> Retained<NSBezierPath> {
        let radius = self.corner_radius(frame);
        match self {
            Self::Rounded(_) => {
                NSBezierPath::bezierPathWithRoundedRect_xRadius_yRadius(frame, radius, radius)
            }
            Self::Notched => {
                let path = NSBezierPath::bezierPath();
                let middle = frame.origin.y + radius;
                let (left, right) = (frame.min().x + radius, frame.max().x - radius);
                turn(&path, NSPoint::new(right, middle), radius, (-90.0, 90.0));
                follow_notch(&path, top_middle(frame));
                turn(&path, NSPoint::new(left, middle), radius, (90.0, 270.0));
                path.closePath();
                path
            }
        }
    }

    /// What is missing of a rounded `frame`.
    pub(super) fn hole(self, frame: NSRect) -> Option<Retained<NSBezierPath>> {
        match self {
            Self::Rounded(_) => None,
            Self::Notched => {
                let path = NSBezierPath::bezierPath();
                let orb = top_middle(frame);
                follow_notch(&path, orb);
                let (half, above) = (half_opening(), orb.y + ABOVE);
                path.lineToPoint(NSPoint::new(orb.x - half, above));
                path.lineToPoint(NSPoint::new(orb.x + half, above));
                path.closePath();
                Some(path)
            }
        }
    }
}

const fn top_middle(frame: NSRect) -> NSPoint {
    NSPoint::new(
        frame.origin.x + frame.size.width / 2.0,
        frame.origin.y + frame.size.height,
    )
}

/// From the middle of the orb to where the top edge starts to bend.
fn half_opening() -> f64 {
    let apart = NOTCH_RADIUS + FILLET_RADIUS;
    apart.mul_add(apart, -FILLET_RADIUS * FILLET_RADIUS).sqrt()
}

/// From the right to the left of `orb`, whose middle is on the top edge.
fn follow_notch(path: &NSBezierPath, orb: NSPoint) {
    let half = half_opening();
    let bend = FILLET_RADIUS.atan2(half).to_degrees();
    let fillet = |x| NSPoint::new(x, orb.y - FILLET_RADIUS);
    turn(
        path,
        fillet(orb.x + half),
        FILLET_RADIUS,
        (90.0, 180.0 - bend),
    );
    path.appendBezierPathWithArcWithCenter_radius_startAngle_endAngle_clockwise(
        orb,
        NOTCH_RADIUS,
        -bend,
        180.0 + bend,
        true,
    );
    turn(path, fillet(orb.x - half), FILLET_RADIUS, (bend, 90.0));
}

/// Counterclockwise, in degrees. A line leads to its start.
fn turn(path: &NSBezierPath, center: NSPoint, radius: f64, (from, to): (f64, f64)) {
    path.appendBezierPathWithArcWithCenter_radius_startAngle_endAngle(center, radius, from, to);
}
