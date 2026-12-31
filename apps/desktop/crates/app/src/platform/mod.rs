//! What only one system can do. Another one is another file with the same functions.

#[cfg(target_os = "macos")]
mod mac;
#[cfg(target_os = "macos")]
pub(crate) use mac::*;

#[cfg(not(target_os = "macos"))]
compile_error!(
    "only the Mac is written so far. `retouche-core` builds everywhere: what is missing is a file \
     here, beside mac.rs"
);
