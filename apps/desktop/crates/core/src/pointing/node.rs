use url::Url;

use crate::geometry::Rect;

/// An element of the screen as the system's accessibility describes it. A trait so that what is
/// read from it, and what must never be, is tested without a screen.
pub trait ScreenNode: Clone {
    /// In plain words, the same on every system: "button", "text field", "web area".
    fn role(&self) -> String;
    /// The name the app gives it, or what a field asks for. Never what someone typed.
    fn name(&self) -> Option<String>;
    /// What a text says, or what a field holds.
    fn value(&self) -> Option<String>;
    fn dom_id(&self) -> Option<String>;
    fn classes(&self) -> Vec<String>;
    fn frame(&self) -> Rect;
    /// The address of a page, or what a link, an image or a file leads to.
    fn url(&self) -> Option<Url>;
    /// What a control says of itself besides its name, as "disabled" or "on".
    fn states(&self) -> Vec<&'static str>;
    fn parent(&self) -> Option<Self>;
    fn children(&self) -> Vec<Self>;
}
