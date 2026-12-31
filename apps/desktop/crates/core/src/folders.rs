use std::path::PathBuf;

/// What Retouche keeps under the person's folder, at the same place on every system: the command
/// line looks for it there.
#[must_use]
pub fn retouche_folder() -> PathBuf {
    let home = std::env::home_dir().unwrap_or_default();
    home.join("Library/Application Support/retouche")
}
