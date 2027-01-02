//! What an agent types to start the CLI: the script in this app, by a name its shell finds.

use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use std::{env, fs, io};

use tauri::path::BaseDirectory;
use tauri::{AppHandle, Manager};
use tokio::process::Command;
use tokio::time::timeout;

const NAME: &str = "retouche";
/// Where the apps of one account put their commands, on a Mac and on Linux.
const COMMANDS: &str = ".local/bin";
/// It reads all the person set up, which can also ask them something and wait.
const SHELL_STARTS_IN: Duration = Duration::from_secs(10);

#[derive(Debug, Default)]
struct Launcher {
    is_found_by_name: AtomicBool,
}

/// The name alone once the shell of the person finds it, else the whole path.
pub(crate) fn command(app: &AppHandle) -> tauri::Result<String> {
    let launcher = app.state::<Launcher>();
    if launcher.is_found_by_name.load(Ordering::Relaxed) {
        return Ok(NAME.into());
    }
    Ok(script(app)?.display().to_string())
}

/// Each time the app starts: it can have moved.
pub(crate) fn add(app: &AppHandle) -> tauri::Result<()> {
    app.manage(Launcher::default());
    // The copy being worked on would take the name from the installed one.
    if tauri::is_dev() {
        return Ok(());
    }
    let script = script(app)?;
    let link = env::home_dir()
        .unwrap_or_default()
        .join(COMMANDS)
        .join(NAME);
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        if let Err(error) = link_to(&script, &link) {
            tracing::warn!(%error, link = %link.display(), "agents get the whole path of the script");
            return;
        }
        let is_found = shell_finds(&link).await;
        app.state::<Launcher>()
            .is_found_by_name
            .store(is_found, Ordering::Relaxed);
    });
    Ok(())
}

/// `build.rs` writes it.
fn script(app: &AppHandle) -> tauri::Result<PathBuf> {
    app.path().resolve(NAME, BaseDirectory::Resource)
}

/// Leaves what another program put there, such as a `retouche` installed from npm.
fn link_to(script: &Path, link: &Path) -> io::Result<()> {
    match fs::read_link(link) {
        Ok(target) if target == script => return Ok(()),
        Ok(target) if is_in_an_app(&target) => fs::remove_file(link)?,
        // Linking fails on what is already there.
        Ok(_) | Err(_) => {}
    }
    std::os::unix::fs::symlink(script, link)
}

fn is_in_an_app(script: &Path) -> bool {
    script.ends_with(Path::new("Contents/Resources").join(NAME))
}

/// As an agent does: the PATH of an app is not the one of a shell.
async fn shell_finds(link: &Path) -> bool {
    let shell = env::var_os("SHELL").unwrap_or_else(|| "/bin/zsh".into());
    let answer = Command::new(shell)
        .args(["-lic", &format!("command -v {NAME}")])
        .stdin(Stdio::null())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .output();
    let Ok(Ok(answer)) = timeout(SHELL_STARTS_IN, answer).await else {
        return false;
    };
    // What the person set up can print lines of its own.
    String::from_utf8_lossy(&answer.stdout)
        .lines()
        .any(|line| Path::new(line) == link)
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::path::{Path, PathBuf};

    use super::link_to;

    const SCRIPT: &str = "/Applications/Retouche Desktop.app/Contents/Resources/retouche";

    fn link_in(folder: &tempfile::TempDir) -> PathBuf {
        folder.path().join("retouche")
    }

    #[test]
    fn the_name_follows_the_app_where_it_goes() {
        let folder = tempfile::tempdir().unwrap();
        let link = link_in(&folder);
        for script in [
            "/Users/sam/Downloads/Retouche Desktop.app/Contents/Resources/retouche",
            SCRIPT,
            SCRIPT,
        ] {
            link_to(Path::new(script), &link).unwrap();
            assert_eq!(fs::read_link(&link).unwrap(), Path::new(script));
        }
    }

    #[test]
    fn a_command_of_another_program_keeps_the_name() {
        let folder = tempfile::tempdir().unwrap();
        let link = link_in(&folder);
        let from_npm = Path::new("../lib/node_modules/retouche-dev/dist/cli.js");
        std::os::unix::fs::symlink(from_npm, &link).unwrap();
        link_to(Path::new(SCRIPT), &link).unwrap_err();
        assert_eq!(fs::read_link(&link).unwrap(), from_npm);

        fs::remove_file(&link).unwrap();
        fs::write(&link, "#!/bin/sh").unwrap();
        link_to(Path::new(SCRIPT), &link).unwrap_err();
        assert_eq!(fs::read_to_string(&link).unwrap(), "#!/bin/sh");
    }

    #[test]
    fn a_mac_without_the_folder_of_commands_is_left_without() {
        let folder = tempfile::tempdir().unwrap();
        let link = folder.path().join("bin/retouche");
        link_to(Path::new(SCRIPT), &link).unwrap_err();
        assert!(!folder.path().join("bin").exists());
    }
}
