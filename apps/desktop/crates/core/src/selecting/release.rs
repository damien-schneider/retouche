const DRAGS_FROM: f64 = 4.0;

/// What the mouse did when it let go.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct MouseRelease {
    /// In points, since it was pressed.
    pub travel: f64,
    pub click_count: u32,
    /// With Shift held, a click selects up to where it is.
    pub is_extending: bool,
    pub has_moved_window: bool,
}

impl MouseRelease {
    #[must_use]
    pub fn can_have_selected(&self) -> bool {
        !self.has_moved_window
            && (self.travel >= DRAGS_FROM || self.click_count >= 2 || self.is_extending)
    }
}
