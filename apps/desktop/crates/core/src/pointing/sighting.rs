use crate::geometry::{Point, Rect};
use crate::recording::{Place, PointedElement, SurroundingElement};

/// What is under the pointer at one instant.
#[derive(Clone, Debug, PartialEq)]
pub struct Sighting {
    /// The same for as long as the pointer stays on one element, even when that one moves.
    pub visit: u64,
    pub pointer: Point,
    pub place: Place,
    pub window_frame: Rect,
    pub element: PointedElement,
    pub inside: Vec<SurroundingElement>,
}

/// Where to draw the outline.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Outline {
    /// Changes with the element, never when that one moves.
    pub visit: u64,
    pub frame: Rect,
}

impl Sighting {
    /// `None` on no element in particular: a whole page outlined points at nothing.
    #[must_use]
    pub fn outline(&self) -> Option<Outline> {
        let is_whole = ["web area", "window"].contains(&self.element.role.as_str());
        (!is_whole).then(|| Outline {
            visit: self.visit,
            frame: self.element.frame.into(),
        })
    }
}
