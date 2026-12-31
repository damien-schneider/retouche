//! The windows of Retouche on the Mac: a bar of glass, a transcript that grows out of it
//! and holds it, and the outline drawn over every app.
//!
//! Glass is for controls, never for what is read: the transcript is opaque, and scrolls under the
//! glass of the bar and of its own buttons.

mod bar;
mod captions;
mod guide;
mod outline;
mod parts;
mod surfaces;
mod toolbar;
mod transcript;

pub use outline::OUTLINE_WINDOW_TITLE;
pub use parts::placement::on_screens_changed;
pub use surfaces::{Appearance, HostedPage, Pages, Surfaces};
pub use toolbar::TranscriptAction;
