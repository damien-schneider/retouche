#![cfg(unix)]

use std::fs::{self, Permissions};
use std::os::unix::fs::PermissionsExt;
use std::path::Path;

use tempfile::{TempDir, tempdir};
use tokio::process::Command;
use tokio::task::spawn_blocking;
use tokio::time::timeout;

use super::fake_mistral::PATIENCE;
use crate::speech::voxtral::{LocalVoxtral, LocalVoxtralStopped};

/// A download of these files, with `program` as the server of the newest build.
fn download(files: &[&str], program: &str) -> TempDir {
    let folder = tempdir().unwrap();
    for file in files {
        write(&folder.path().join(file), "");
    }
    write(&folder.path().join("llama-b9999/llama-server"), "exit 1");
    write(&folder.path().join("llama-b10000/llama-server"), program);
    folder
}

fn write(file: &Path, text: &str) {
    fs::create_dir_all(file.parent().unwrap()).unwrap();
    fs::write(file, format!("#!/bin/sh\n{text}\n")).unwrap();
    fs::set_permissions(file, Permissions::from_mode(0o700)).unwrap();
}

const VOICE: &str = "voxtral/mmproj-Q8_0.gguf";
const PRECISE: &str = "voxtral/Q4_K_M.gguf";
const SMALL: &str = "voxtral/Q2_K.gguf";
const LISTENS: &str = "echo 'server is listening on http://127.0.0.1:4242' >&2";

#[test]
fn nothing_is_downloaded_until_every_file_is_there() {
    for files in [&[][..], &[VOICE], &[PRECISE, SMALL]] {
        let folder = download(files, LISTENS);
        assert_eq!(LocalVoxtral::downloaded_in(folder.path()), None);
    }
}

#[tokio::test]
async fn the_newest_build_starts_with_the_most_precise_weights() {
    let program = format!("echo \"$@\" > \"$(dirname \"$0\")/arguments\"\n{LISTENS}\nsleep 60");
    let folder = download(&[VOICE, PRECISE, SMALL], &program);
    let model = LocalVoxtral::downloaded_in(folder.path()).unwrap();
    let running = timeout(PATIENCE, model.start()).await.unwrap().unwrap();
    assert_eq!(
        running.server().address,
        "ws://127.0.0.1:4242/v1/realtime?intent=transcription"
    );
    let arguments = fs::read_to_string(folder.path().join("llama-b10000/arguments")).unwrap();
    assert!(arguments.contains("Q4_K_M.gguf --mmproj"), "{arguments}");
}

#[tokio::test]
async fn the_model_leaves_the_memory_once_dropped() {
    // The pipe ends when the program holding it does.
    let program = format!("exec 5> \"$(dirname \"$0\")/alive\"\n{LISTENS}\nexec sleep 60");
    let folder = download(&[VOICE, SMALL], &program);
    let alive = folder.path().join("llama-b10000/alive");
    let made = Command::new("mkfifo").arg(&alive).status().await.unwrap();
    assert!(made.success());
    let ended = spawn_blocking(move || fs::read(alive));

    let model = LocalVoxtral::downloaded_in(folder.path()).unwrap();
    let running = timeout(PATIENCE, model.start()).await.unwrap().unwrap();
    drop(running);
    let read = timeout(PATIENCE, ended).await.unwrap().unwrap();
    assert_eq!(read.unwrap(), b"");
}

#[tokio::test]
async fn a_model_that_ends_at_once_did_not_start() {
    let folder = download(&[VOICE, PRECISE], "echo 'out of memory'\nexit 1");
    let model = LocalVoxtral::downloaded_in(folder.path()).unwrap();
    let started = timeout(PATIENCE, model.start()).await.unwrap();
    assert_eq!(started.unwrap_err(), LocalVoxtralStopped);
}
