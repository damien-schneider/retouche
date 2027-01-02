use std::path::PathBuf;

use tauri::path::BaseDirectory;
use tauri::{AppHandle, Manager};
use tauri_plugin_clipboard_manager::ClipboardExt;

use crate::controls::Failure;
use crate::retouche::Retouche;

/// The script in this app that runs the `retouche` command. `build.rs` writes it.
pub(crate) fn script(app: &AppHandle) -> tauri::Result<PathBuf> {
    app.path().resolve("retouche", BaseDirectory::Resource)
}

/// Tells whether it is on the clipboard. The bar says when it is not.
pub(crate) fn copy_prompt(app: &AppHandle) -> bool {
    let copied = script(app).map(|script| prompt(&script.display().to_string()));
    let copied = copied
        .map_err(|error| error.to_string())
        .and_then(|prompt| {
            app.clipboard()
                .write_text(prompt)
                .map_err(|error| error.to_string())
        });
    if let Err(error) = &copied {
        tracing::error!(error, "the prompt is not on the clipboard");
        app.state::<Retouche>().tell(Failure::PromptNotCopied);
    }
    copied.is_ok()
}

fn prompt(script: &str) -> String {
    format!(
        "I use Retouche to record my screen and my voice while I tell you what to change. Run \
         `\"{script}\" look` to read what I point at and what I say: each element, the page and app \
         it is in, the project folder that serves it, and pictures.\n\n\
         Follow along while I talk: each answer ends with the command that waits for what comes \
         next. Run it again and again until the recording is finished. I can switch between \
         projects, so make each change in the project of the element I point at.\n\n\
         If the first answer is about a finished recording, or there is none yet, I'm about to \
         start a new one. Don't act on the finished one: run the command that ends the answer, or \
         `\"{script}\" look --wait 50` if there is none, again and again until I start."
    )
}
