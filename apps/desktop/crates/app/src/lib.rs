//! The Retouche app: its windows, its menus, and what its pages can ask of it.
//!
//! What a recording is lives in `retouche_core`. What only one system can do is behind `platform`.

mod agent;
mod commands;
mod contract;
mod controls;
mod following;
mod images;
mod launcher;
mod menus;
mod pages;
mod platform;
mod quitting;
mod retouche;
mod settings;
mod tray;

pub use contract::contract;

use retouche_core::recording::RecordingsFolder;
use tauri::{AppHandle, Manager};
use tauri_plugin_clipboard_manager as clipboard;
use tauri_plugin_single_instance as single_instance;
use tracing_subscriber::EnvFilter;

use self::retouche::Retouche;

pub fn run() -> tauri::Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::try_from_default_env().unwrap_or_else(|_| "warn".into()))
        .init();
    let contract = contract();
    let app = platform::start_behind(tauri::Builder::default())
        .plugin(single_instance::init(|app, _, _| pages::come_back(app)))
        .plugin(clipboard::init())
        .register_asynchronous_uri_scheme_protocol(images::PICTURE, images::answer_picture)
        .register_asynchronous_uri_scheme_protocol(images::APP_ICON, images::answer_app_icon)
        .invoke_handler(contract.invoke_handler())
        .menu(menus::app_menu)
        .on_menu_event(menus::choose)
        .on_window_event(pages::on_window_event)
        .setup(move |app| {
            contract.mount_events(app)?;
            start(app.handle())?;
            Ok(())
        })
        .build(tauri::generate_context!())?;
    app.run(quitting::on_run_event);
    Ok(())
}

fn start(app: &AppHandle) -> tauri::Result<()> {
    platform::stay_out_of_the_dock(app)?;
    let settings = app.path().app_config_dir()?.join("settings.json");
    app.manage(Retouche::new(settings));
    launcher::add(app)?;
    pages::open(app)?;
    tray::add(app)?;
    following::follow(app);
    clean_up_recordings();
    Ok(())
}

fn clean_up_recordings() {
    tauri::async_runtime::spawn_blocking(|| {
        if let Err(error) = RecordingsFolder::default().clean_up() {
            tracing::error!(%error, "old and empty recordings are still there");
        }
    });
}
