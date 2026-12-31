use serde::{Deserialize, Serialize};

/// In points, from the top left of the main display, as every place on screen here.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Rect {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

impl Rect {
    #[must_use]
    pub fn area(self) -> f64 {
        self.width * self.height
    }

    #[must_use]
    pub fn max_x(self) -> f64 {
        self.x + self.width
    }

    #[must_use]
    pub fn max_y(self) -> f64 {
        self.y + self.height
    }

    /// `None` when they share no area.
    #[must_use]
    pub fn intersection(self, other: Self) -> Option<Self> {
        let x = self.x.max(other.x);
        let y = self.y.max(other.y);
        let width = self.max_x().min(other.max_x()) - x;
        let height = self.max_y().min(other.max_y()) - y;
        (width > 0.0 && height > 0.0).then_some(Self {
            x,
            y,
            width,
            height,
        })
    }

    /// Moved no further than it takes to fit in `bounds`, and smaller only when `bounds` is.
    #[must_use]
    pub fn brought_inside(self, bounds: Self) -> Self {
        let width = self.width.min(bounds.width);
        let height = self.height.min(bounds.height);
        Self {
            x: self.x.max(bounds.x).min(bounds.max_x() - width),
            y: self.y.max(bounds.y).min(bounds.max_y() - height),
            width,
            height,
        }
    }
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
pub struct Point {
    pub x: i32,
    pub y: i32,
}

/// A rectangle in whole points, as it is written.
#[derive(Clone, Copy, Debug, Default, Deserialize, Eq, PartialEq, Serialize)]
pub struct Frame {
    pub height: i32,
    pub width: i32,
    pub x: i32,
    pub y: i32,
}

impl From<Rect> for Frame {
    fn from(rect: Rect) -> Self {
        Self {
            height: whole(rect.height),
            width: whole(rect.width),
            x: whole(rect.x),
            y: whole(rect.y),
        }
    }
}

impl From<Frame> for Rect {
    fn from(frame: Frame) -> Self {
        Self {
            x: frame.x.into(),
            y: frame.y.into(),
            width: frame.width.into(),
            height: frame.height.into(),
        }
    }
}

/// The nearest whole point. Out of range, it stops at the last one there is.
#[expect(clippy::cast_possible_truncation, reason = "a float cast saturates")]
#[must_use]
pub const fn whole(points: f64) -> i32 {
    points.round() as i32
}
