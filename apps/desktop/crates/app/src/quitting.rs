use std::time::Duration;

use tauri::async_runtime::{block_on, spawn};
use tauri::{AppHandle, Manager, RunEvent};
use tokio::time::timeout;

use crate::pages;
use crate::retouche::Retouche;

/// macOS kills an app that takes longer to leave.
const LONGEST: Duration = Duration::from_secs(4);

/// The last words said are written before the app is gone.
pub(crate) fn on_run_event(app: &AppHandle, event: RunEvent) {
    match event {
        RunEvent::ExitRequested { api, .. } if app.state::<Retouche>().recorder.is_writing() => {
            api.prevent_exit();
            if !app.state::<Retouche>().begin_quitting() {
                return;
            }
            let app = app.clone();
            spawn(async move {
                app.state::<Retouche>().recorder.finish_writing().await;
                app.exit(0);
            });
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
