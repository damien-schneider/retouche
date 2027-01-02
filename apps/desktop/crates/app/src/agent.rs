use retouche_core::recording::RecordingsFolder;
use tauri::{AppHandle, Manager};
use tauri_plugin_clipboard_manager::ClipboardExt;

use crate::controls::{Failure, RetoucheView};
use crate::launcher;
use crate::retouche::Retouche;

/// Tells whether it is on the clipboard. The bar says when it is not.
pub(crate) fn copy_prompt(app: &AppHandle) -> bool {
    let moment = Moment::of(app.state::<Retouche>().view());
    let copied = launcher::command(app).map(|command| prompt(&in_a_shell(&command), &moment));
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

/// What the person is at when they copy the prompt.
enum Moment {
    Recording,
    AboutToRecord,
    /// With a finished conversation in sight, by its id.
    Reading(String),
}

impl Moment {
    fn of(view: RetoucheView) -> Self {
        if view.recorder.is_writing() {
            return Self::Recording;
        }
        view.prompted_conversation
            .map_or(Self::AboutToRecord, Self::Reading)
    }
}

fn prompt(retouche: &str, moment: &Moment) -> String {
    let wait = command_to_wait(retouche);
    let to_do = match moment {
        Moment::Recording => format!("I'm recording now: run `{retouche} look`."),
        Moment::AboutToRecord => format!(
            "I'm about to start. Run `{wait}` again and again until I do. It waits for me, and \
             leaves out what I recorded before."
        ),
        Moment::Reading(conversation) => format!(
            "Start with what I already recorded: run `{retouche} look --conversation \
             {conversation}`. While an answer ends by telling you to read on, run the command it \
             gives. Then make the changes I ask for. Each answer says when I recorded it and what \
             time it is now: if it is old, check what the code already does, and skip what is \
             done.\n\n\
             Then stay with me, even if there was nothing to do: I can record more. Run `{wait}` \
             again and again until I do."
        ),
    };
    format!(
        "I use Retouche to record my screen and my voice while I tell you what to change. \
         `{retouche} look` prints what I point at and what I say: each element, the page and app \
         it is in, the project folder that serves it, and pictures.\n\n\
         {to_do}\n\n\
         Follow along while I talk: each answer ends with the command that waits for what comes \
         next. Run it again and again until the recording is finished. I can switch between \
         projects, so make each change in the project of the element I point at.\n\n\
         Use subagents when it makes sense. Give each request that stands on its own to one, with \
         my words, the element, its project and its pictures, and run them in parallel. Keep \
         requests that touch the same files together. If subagents can work in the background, go \
         on following me meanwhile."
    )
}

/// From now on. `mark.ts` reads the mark: a recording, then how many of its lines were read.
fn command_to_wait(retouche: &str) -> String {
    let now = RecordingsFolder::name_from_now_on();
    format!("{retouche} look --after {now}.0 --wait 50")
}
