//! What the person has selected, in whatever app is in front.

mod copied;
mod release;
mod text;
mod trail;

pub use copied::{CopiedText, copied_text};
pub use release::MouseRelease;
pub use text::{SelectableNode, SelectedText, selected_text_around};
pub use trail::SelectionTrail;
