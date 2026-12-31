//! What the role of an element says about it.

use super::ScreenNode;

pub const APPLICATION: &str = "application";
pub const TEXT: &str = "static text";
pub const TEXT_AREA: &str = "text area";
pub const WEB_AREA: &str = "web area";
pub const WINDOW: &str = "window";

const FIELDS: [&str; 5] = [
    "combo box",
    "search field",
    "secure text field",
    TEXT_AREA,
    "text field",
];
/// The fields are controls too.
const OTHER_CONTROLS: [&str; 12] = [
    "button",
    "check box",
    "disclosure triangle",
    "link",
    "menu bar item",
    "menu button",
    "menu item",
    "pop up button",
    "radio button",
    "slider",
    "switch",
    "tab",
];
const MAX_ANCESTORS: usize = 60;

#[must_use]
pub fn is_field(role: &str) -> bool {
    FIELDS.contains(&role)
}

#[must_use]
pub fn is_control(role: &str) -> bool {
    is_field(role) || OTHER_CONTROLS.contains(&role)
}

/// It holds the page or the window, so it says nothing about what was meant.
#[must_use]
pub fn is_root(role: &str) -> bool {
    [APPLICATION, WEB_AREA, WINDOW].contains(&role)
}

#[must_use]
pub fn is_page(role: &str) -> bool {
    role == WEB_AREA
}

/// The element, then those around it, nearest first, up to its window. Each comes with its role,
/// which is slow to ask an app for twice.
pub fn ancestry<N: ScreenNode>(node: N) -> impl Iterator<Item = (N, String)> {
    let role = node.role();
    std::iter::successors(Some((node, role)), |(node, _)| {
        let parent = node.parent()?;
        let role = parent.role();
        (role != APPLICATION).then_some((parent, role))
    })
    .take(MAX_ANCESTORS)
}
