use tauri::{AppHandle, Manager};
use tauri_plugin_clipboard_manager::ClipboardExt;

use crate::controls::Failure;
use crate::launcher;
use crate::retouche::Retouche;

/// Tells whether it is on the clipboard. The bar says when it is not.
pub(crate) fn copy_prompt(app: &AppHandle) -> bool {
    let conversation = app.state::<Retouche>().view().prompted_conversation;
    let copied = launcher::command(app)
        .map(|command| prompt(&in_a_shell(&command), conversation.as_deref()));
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

fn in_a_shell(command: &str) -> String {
    if command.contains(' ') {
        format!("\"{command}\"")
    } else {
        command.to_owned()
    }
}

fn prompt(retouche: &str, conversation: Option<&str>) -> String {
    conversation.map_or_else(
        || prompt_to_follow(retouche),
        |id| prompt_to_read(retouche, id),
    )
}

fn prompt_to_follow(retouche: &str) -> String {
    format!(
        "I use Retouche to record my screen and my voice while I tell you what to change. Run \
         `{retouche} look` to read what I point at and what I say: each element, the page and app \
         it is in, the project folder that serves it, and pictures.\n\n\
         Follow along while I talk: each answer ends with the command that waits for what comes \
         next. Run it again and again until the recording is finished. I can switch between \
         projects, so make each change in the project of the element I point at.\n\n\
         Read to the last recording first. If it is finished, or there is none yet, I'm about to \
         start a new one. Don't act on the finished one: run the command that ends the answer, or \
         `{retouche} look --wait 50` if there is none, again and again until I start."
    )
}

fn prompt_to_read(retouche: &str, conversation: &str) -> String {
    format!(
        "I used Retouche to record my screen and my voice while I told you what to change. Run \
         `{retouche} look --conversation {conversation}` to read what I pointed at and what I \
         said: each element, the page and app it is in, the project folder that serves it, and \
         pictures.\n\n\
         While an answer ends by telling you to read on, run the command it gives. Then make the \
         changes I ask for, each in the project of the element I pointed at. Each answer says when \
         I recorded it and what time it is now: if it is old, check what the code already does, \
         and skip what is done.\n\n\
         If the last answer says the recording is live, I'm still talking: run the command that \
         ends each answer, again and again, until it is finished."
    )
}
