use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use tauri::async_runtime::{block_on, spawn};
use tauri::{AppHandle, Manager, RunEvent};
use tokio::time::{sleep, timeout};

use crate::controls::OnScreen;
use crate::retouche::Retouche;
use crate::{pages, platform};

/// macOS kills an app that takes longer to leave.
const LONGEST: Duration = Duration::from_secs(4);
/// The shortest time the pages say that Retouche is quitting. It can be gone in 50 ms, and nobody would
/// know whether it quit or crashed.
const SAID_FOR: Duration = Duration::from_millis(600);
/// The time the windows take to fade out.
const FADING: Duration = Duration::from_millis(280);

/// Nothing keeps it open any more.
static IS_DONE: AtomicBool = AtomicBool::new(false);

/// The last words said are written before the app is gone.
pub(crate) fn on_run_event(app: &AppHandle, event: RunEvent) {
    match event {
        RunEvent::ExitRequested { api, .. } if is_kept_open(&app.state::<Retouche>()) => {
            api.prevent_exit();
            if app.state::<Retouche>().begin_quitting() {
                spawn(leave(app.clone()));
            }
        }
        // Opened again from the Finder or Spotlight.
        #[cfg(target_os = "macos")]
        RunEvent::Reopen { .. } => pages::come_back(app),
        // Asked by the system, which leaves no time for the above.
        RunEvent::Exit => {
            let retouche = app.state::<Retouche>();
            if retouche.recorder.is_writing() {
                let finished = block_on(timeout(LONGEST, retouche.recorder.finish_writing()));
                if finished.is_err() {
                    tracing::error!("the last words are lost");
                }
            }
            retouche.settings.save();
        }
        _ => {}
    }
}

/// With nothing to write and nothing on the screen, there is nothing to wait for, nor to say.
fn is_kept_open(retouche: &Retouche) -> bool {
    !IS_DONE.load(Ordering::Relaxed)
        && (retouche.recorder.is_writing() || retouche.on_screen() != OnScreen::Nothing)
}

/// The pages say it from `begin_quitting` on, and until they are gone.
async fn leave(app: AppHandle) {
    let retouche = app.state::<Retouche>();
    tokio::join!(retouche.recorder.finish_writing(), sleep(SAID_FOR));
    platform::show(&app, OnScreen::Nothing);
    sleep(FADING).await;
    IS_DONE.store(true, Ordering::Relaxed);
    app.exit(0);
}
