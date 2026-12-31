//! Carries what changes in the recorder and the controls to the pages, the menus and the screen.

use std::time::Duration;

use retouche_core::captions::Captions;
use serde::Serialize;
use specta::Type;
use tauri::async_runtime::spawn;
use tauri::{AppHandle, Manager};
use tauri_specta::Event;

use crate::controls::RetoucheView;
use crate::retouche::Retouche;
use crate::{pages, platform, tray};

const LOOK_AT_PERMISSIONS_EVERY: Duration = Duration::from_secs(1);
/// The time the last words take to blur out.
const CAPTIONS_LEAVING: Duration = Duration::from_millis(500);

/// The words to show over the screen.
#[derive(Clone, Debug, Event, Serialize, Type)]
pub(crate) struct CaptionsChanged(Captions);

/// The root mean square of the voice, from 0 to 1. Kept out of the view: at each piece heard, every
/// page would draw itself again.
#[derive(Clone, Copy, Debug, Event, Serialize, Type)]
pub(crate) struct VoiceLevel(f32);

pub(crate) fn follow(app: &AppHandle) {
    spawn(follow_view(app.clone()));
    spawn(follow_captions(app.clone()));
    spawn(follow_voice(app.clone()));
    spawn(follow_pointer(app.clone()));
    spawn(wait_for_permissions(app.clone()));
    let app = app.clone();
    spawn(async move {
        let retouche = app.state::<Retouche>();
        tokio::join!(retouche.load_hearings(), retouche.settings.keep_saving());
    });
}

async fn follow_view(app: AppHandle) {
    let retouche = app.state::<Retouche>();
    let (mut controls, mut recorder) = (retouche.controls(), retouche.recorder.state());
    let mut shown = None;
    loop {
        let view = retouche.view();
        if shown.as_ref() != Some(&view) {
            platform::let_bar_take_keyboard(&app, view.has_something_to_type());
            platform::let_conversation_start(&app, view.can_start_conversation());
            if says_something_new(shown.as_ref(), &view) {
                pages::come_back(&app);
            }
            report(view.emit(&app));
            report(tray::show(&app, &view, &controls.borrow().clone()));
            shown = Some(view);
        }
        let changed = tokio::select! {
            changed = controls.changed() => changed,
            changed = recorder.changed() => changed,
        };
        if changed.is_err() {
            return;
        }
    }
}

/// The bar is where it is told: put away, nobody would know that a recording stopped, or that Retouche
/// is on its way out.
fn says_something_new(before: Option<&RetoucheView>, now: &RetoucheView) -> bool {
    before.is_some_and(|before| {
        (now.notice.is_some() && before.notice != now.notice)
            || (now.is_quitting && !before.is_quitting)
    })
}

async fn follow_captions(app: AppHandle) {
    let mut captions = app.state::<Retouche>().recorder.captions();
    while captions.changed().await.is_ok() {
        let heard = captions.borrow_and_update().clone();
        let has_words = !heard.lines().is_empty();
        report(CaptionsChanged(heard).emit(&app));
        if !has_words {
            tokio::time::sleep(CAPTIONS_LEAVING).await;
        }
        // Said again meanwhile, they come next, and stay.
        if has_words || !captions.has_changed().unwrap_or(false) {
            platform::show_captions(&app, has_words);
        }
    }
}

async fn follow_voice(app: AppHandle) {
    let mut level = app.state::<Retouche>().recorder.voice_level();
    while level.changed().await.is_ok() {
        let now = *level.borrow_and_update();
        report(VoiceLevel(now).emit(&app));
    }
}

async fn follow_pointer(app: AppHandle) {
    let mut pointed = app.state::<Retouche>().recorder.pointed();
    while pointed.changed().await.is_ok() {
        platform::show_outline(&app, *pointed.borrow_and_update());
    }
}

/// The system tells nobody when a permission changes, so this looks again while one is missing.
async fn wait_for_permissions(app: AppHandle) {
    let retouche = app.state::<Retouche>();
    let mut controls = retouche.controls();
    while controls
        .wait_for(|controls| !controls.missing.is_empty())
        .await
        .is_ok()
    {
        tokio::time::sleep(LOOK_AT_PERMISSIONS_EVERY).await;
        retouche.look_at_permissions();
    }
}

fn report(done: tauri::Result<()>) {
    if let Err(error) = done {
        tracing::error!(%error, "a change is not shown");
    }
}
