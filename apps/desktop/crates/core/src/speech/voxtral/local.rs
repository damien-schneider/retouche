use std::fs;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::Duration;

use tokio::io::{AsyncBufReadExt, AsyncRead, BufReader};
use tokio::process::{Child, Command};
use tokio::sync::mpsc;
use tokio::time::timeout;

use super::VoxtralServer;
use crate::folders::retouche_folder;

const START_LIMIT: Duration = Duration::from_secs(60);
const LOGGED_CHARACTERS: usize = 1000;
/// The most precise first.
const WEIGHTS: [&str; 2] = ["Q4_K_M.gguf", "Q2_K.gguf"];
const VOICE: &str = "mmproj-Q8_0.gguf";
#[rustfmt::skip]
const SERVER_ARGUMENTS: [&str; 11] = [
    "--host", "127.0.0.1", "--port", "0", "--n-gpu-layers", "99", "--ctx-size", "4096",
    "--parallel", "1", "--no-ui",
];
/// Becomes the server, and leaves a watcher that ends it once the pipe closes.
/// Retouche killed outright then leaves no model in memory.
const STOPS_WITH_ITS_PARENT: &str = r#"
exec 3<&0
{ cat <&3; kill $$; } >/dev/null 2>&1 &
exec "$@" </dev/null 3<&-
"#;

#[derive(Clone, Copy, Debug, Eq, PartialEq, thiserror::Error)]
#[error("the local model did not start")]
pub struct LocalVoxtralStopped;

/// The Voxtral model and the llama.cpp server that voice sessions download, in
/// `packages/retouche/src/server/voice/transcribers/local/local-catalog.ts`.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct LocalVoxtral {
    program: PathBuf,
    voice: PathBuf,
    weights: PathBuf,
}

impl LocalVoxtral {
    /// The most precise one there. `None` when none is.
    #[must_use]
    pub fn downloaded() -> Option<Self> {
        Self::downloaded_in(&retouche_folder().join("local-speech"))
    }

    #[must_use]
    pub fn downloaded_in(folder: &Path) -> Option<Self> {
        let voxtral = folder.join("voxtral");
        let present = |file: PathBuf| file.exists().then_some(file);
        Some(Self {
            program: present(folder.join(newest_build(folder)?).join("llama-server"))?,
            voice: present(voxtral.join(VOICE))?,
            weights: WEIGHTS
                .into_iter()
                .find_map(|weights| present(voxtral.join(weights)))?,
        })
    }

    /// Takes some 5 seconds, and 4 GB of memory until what it returns is dropped.
    pub async fn start(&self) -> Result<RunningVoxtral, LocalVoxtralStopped> {
        let mut process = self.command().spawn().map_err(|error| {
            tracing::error!(%error, "the local model can't be run");
            LocalVoxtralStopped
        })?;
        let mut lines = lines_of(&mut process);
        let mut said = String::new();
        let address = timeout(START_LIMIT, address_in(&mut lines, &mut said)).await;
        let Ok(Some(address)) = address else {
            let said = last_characters(&said);
            tracing::error!(said, "the local model did not start");
            return Err(LocalVoxtralStopped);
        };
        Ok(RunningVoxtral {
            server: VoxtralServer::llama(&address),
            process,
        })
    }

    fn command(&self) -> Command {
        let mut command = Command::new("/bin/sh");
        command
            .args(["-c", STOPS_WITH_ITS_PARENT, "sh"])
            .arg(&self.program)
            .arg("--model")
            .arg(&self.weights)
            .arg("--mmproj")
            .arg(&self.voice)
            .args(SERVER_ARGUMENTS)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true);
        command
    }
}

/// The model, in memory until this is dropped.
#[derive(Debug)]
pub struct RunningVoxtral {
    server: VoxtralServer,
    #[expect(dead_code, reason = "held for its drop, which ends the server")]
    process: Child,
}

impl RunningVoxtral {
    #[must_use]
    pub const fn server(&self) -> &VoxtralServer {
        &self.server
    }
}

/// By number: `llama-b13002` comes after `llama-b9999`.
fn newest_build(folder: &Path) -> Option<String> {
    fs::read_dir(folder)
        .ok()?
        .filter_map(|entry| entry.ok()?.file_name().into_string().ok())
        .filter(|name| name.starts_with("llama-"))
        .max_by_key(|name| build_number(name))
}

fn build_number(name: &str) -> Option<u64> {
    let digits = name.trim_start_matches(|character: char| !character.is_ascii_digit());
    digits.parse().ok()
}

fn lines_of(process: &mut Child) -> mpsc::UnboundedReceiver<String> {
    let (line, lines) = mpsc::unbounded_channel();
    if let Some(output) = process.stdout.take() {
        tokio::spawn(read_lines(output, line.clone()));
    }
    if let Some(errors) = process.stderr.take() {
        tokio::spawn(read_lines(errors, line));
    }
    lines
}

/// Read to its end, also once nobody wants the lines: unread, it would fill up and block the
/// server.
async fn read_lines(output: impl AsyncRead + Unpin, lines: mpsc::UnboundedSender<String>) {
    let mut output = BufReader::new(output);
    let mut line = Vec::new();
    while matches!(output.read_until(b'\n', &mut line).await, Ok(1..)) {
        let _ = lines.send(String::from_utf8_lossy(&line).into_owned());
        line.clear();
    }
}

/// `None` when the server ends without one. What it says goes to `said`.
async fn address_in(
    lines: &mut mpsc::UnboundedReceiver<String>,
    said: &mut String,
) -> Option<String> {
    while let Some(line) = lines.recv().await {
        if let Some(address) = listening_address(&line) {
            return Some(address.to_owned());
        }
        said.push_str(&line);
    }
    None
}

fn listening_address(line: &str) -> Option<&str> {
    let (_, address) = line.split_once("listening on ")?;
    let address = address.split_whitespace().next()?;
    let port = address.strip_prefix("http://127.0.0.1:")?;
    port.parse::<u16>().is_ok().then_some(address)
}

fn last_characters(text: &str) -> &str {
    let start = text.char_indices().rev().nth(LOGGED_CHARACTERS - 1);
    start
        .and_then(|(start, _)| text.get(start..))
        .unwrap_or(text)
}
