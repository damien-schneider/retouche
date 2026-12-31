//! What the pages ask. Each one hands over to what does it.
#![expect(
    clippy::needless_pass_by_value,
    reason = "Tauri gives each argument away"
)]

pub(crate) mod bar;
pub(crate) mod transcript;
