#[cfg(target_os = "macos")]
mod permission;
#[cfg(target_os = "macos")]
mod senses;
#[cfg(target_os = "macos")]
mod speech;
#[cfg(target_os = "macos")]
pub mod surface;
#[cfg(target_os = "macos")]
pub mod system;

#[cfg(target_os = "macos")]
pub use permission::Permission;
#[cfg(target_os = "macos")]
pub use senses::MacSenses;
#[cfg(target_os = "macos")]
pub use speech::AppleSpeech;
