use std::path::Path;
use std::{env, fs, io};

fn main() -> io::Result<()> {
    write_launcher()?;
    tauri_build::build();
    Ok(())
}

/// What agents run, at a path that never changes: `resources/retouche`, copied in the app.
///
/// An app for this computer starts the CLI of this clone, a released one the CLI on npm.
fn write_launcher() -> io::Result<()> {
    println!("cargo::rerun-if-env-changed=RETOUCHE_RELEASE");
    println!("cargo::rerun-if-changed=resources/retouche");
    let cli = if env::var_os("RETOUCHE_RELEASE").is_some() {
        "npx -y retouche-dev@latest".to_owned()
    } else {
        let clone = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../../..")
            .canonicalize()?;
        format!(
            "node \"{}\"",
            clone.join("packages/retouche/dist/cli.js").display()
        )
    };
    let script = format!("#!/bin/sh\nexport RETOUCHE_COMMAND=\"$0\"\nexec {cli} \"$@\"\n");
    let launcher = Path::new("resources/retouche");
    if fs::read_to_string(launcher).is_ok_and(|written| written == script) {
        return Ok(());
    }
    fs::create_dir_all("resources")?;
    fs::write(launcher, script)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(launcher, fs::Permissions::from_mode(0o755))?;
    }
    Ok(())
}
