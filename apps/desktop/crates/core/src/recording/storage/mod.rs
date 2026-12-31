//! Recordings on the disk.

mod file;
mod folder;

pub use file::RecordingFile;
pub use folder::{NotTrashed, RecordingsFolder};
