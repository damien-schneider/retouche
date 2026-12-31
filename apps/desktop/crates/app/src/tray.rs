//! The icon in the menu bar.

use std::sync::Mutex;

use tauri::image::Image;
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Manager, include_image};

use retouche_core::recorder::RecorderState;

use crate::controls::{Controls, RetoucheView};
use crate::menus;

const ID: &str = "retouche";
const RESTING: Image<'_> = include_image!("icons/tray.png");
const RECORDING: Image<'_> = include_image!("icons/tray-recording.png");

/// What its menu was last made of. A recording changes the view each second, which must not close a
/// menu someone reads.
#[derive(Default)]
struct Shown(Mutex<Option<(RetoucheView, Controls)>>);

pub(crate) fn add(app: &AppHandle) -> tauri::Result<()> {
    app.manage(Shown::default());
    let mut icon = TrayIconBuilder::with_id(ID)
        // Drawn in the color of the menu bar.
        .icon_templated(RESTING)
        .tooltip("Retouche");
    if tauri::is_dev() {
        // The installed one has the same icon, beside it.
        icon = icon.title("Dev");
    }
    icon.build(app)?;
    Ok(())
}

pub(crate) fn show(app: &AppHandle, view: &RetoucheView, controls: &Controls) -> tauri::Result<()> {
    let state = app.state::<Shown>();
    let Ok(mut shown) = state.0.lock() else {
        return Ok(());
    };
    let next = (without_time(view), controls.clone());
    if shown.as_ref() == Some(&next) {
        return Ok(());
    }
    if let Some(tray) = app.tray_by_id(ID) {
        let is_recording = matches!(view.recorder, RecorderState::Recording { .. });
        let was_recording = shown
            .as_ref()
            .is_some_and(|(view, _)| matches!(view.recorder, RecorderState::Recording { .. }));
        if is_recording != was_recording {
            tray.set_icon_templated(Some(if is_recording { RECORDING } else { RESTING }))?;
            tray.set_tooltip(Some(if is_recording {
                "Retouche is recording"
            } else {
                "Retouche"
            }))?;
        }
        tray.set_menu(Some(menus::whole_menu(app, view, controls)?))?;
    }
    *shown = Some(next);
    Ok(())
}

fn without_time(view: &RetoucheView) -> RetoucheView {
    let recorder = match &view.recorder {
        RecorderState::Recording { id, .. } => RecorderState::Recording {
            id: id.clone(),
            seconds: 0,
            lines_written: 0,
        },
        RecorderState::Preparing { .. } => RecorderState::Preparing { download: None },
        other => other.clone(),
    };
    RetoucheView {
        recorder,
        ..view.clone()
    }
}
