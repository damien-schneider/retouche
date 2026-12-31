use retouche_core::geometry::Rect;
use retouche_core::speech::voxtral::MistralKeyProblem;
use serde::Deserialize;
use specta::Type;
use tauri::{AppHandle, State, WebviewWindow};

use crate::controls::RetoucheView;
use crate::menus::PagePoint;
use crate::platform::{self, Permission};
use crate::retouche::Retouche;
use crate::{agent, menus, pages};

const MISTRAL_KEYS: &str = "https://console.mistral.ai/api-keys";

#[tauri::command]
pub(crate) fn read_view(retouche: State<'_, Retouche>) -> RetoucheView {
    retouche.view()
}

#[tauri::command]
pub(crate) fn record(retouche: State<'_, Retouche>) {
    retouche.record();
}

#[tauri::command]
pub(crate) fn stop(retouche: State<'_, Retouche>) {
    retouche.recorder.stop();
}

#[tauri::command]
pub(crate) fn quit(app: AppHandle) {
    app.exit(0);
}

#[tauri::command]
pub(crate) fn toggle_transcript(app: AppHandle) {
    pages::toggle_transcript(&app);
}

/// Tells whether it is on the clipboard.
#[tauri::command]
pub(crate) fn copy_prompt(app: AppHandle) -> bool {
    agent::copy_prompt(&app)
}

#[tauri::command]
pub(crate) fn dismiss_notice(retouche: State<'_, Retouche>) {
    retouche.dismiss_notice();
}

/// Returns before the person answers: the view changes when they have.
#[tauri::command]
pub(crate) fn ask_permission(app: AppHandle, permission: Permission) {
    platform::ask_permission(&app, permission);
}

#[tauri::command]
pub(crate) async fn save_mistral_key(
    retouche: State<'_, Retouche>,
    key: String,
) -> Result<(), MistralKeyProblem> {
    retouche.save_mistral_key(&key).await
}

#[tauri::command]
pub(crate) fn open_mistral_keys() {
    platform::open_web_page(MISTRAL_KEYS);
}

/// Returns once it is closed. `below` is where its corner goes, in the page.
#[tauri::command(async)]
pub(crate) fn show_transcriber_menu(window: WebviewWindow, below: PagePoint) -> Result<(), ()> {
    menus::pop_up(&window, menus::transcriber_menu, below)
}

/// What the transcriber leaves to pick: where it runs, or the language it hears.
#[tauri::command(async)]
pub(crate) fn show_ways_menu(window: WebviewWindow, below: PagePoint) -> Result<(), ()> {
    menus::pop_up(&window, menus::ways_menu, below)
}

/// The same as under the icon of the menu bar, where the pointer is.
#[tauri::command(async)]
pub(crate) fn show_menu(window: WebviewWindow, below: PagePoint) -> Result<(), ()> {
    menus::pop_up(&window, menus::whole_menu, below)
}

/// Fits the glass to what the page shows.
#[tauri::command]
pub(crate) fn fit_bar(app: AppHandle, width: f64, height: f64) {
    platform::fit_bar(&app, width, height);
}

/// The glass of the card, or none once the page shows no card.
#[tauri::command]
pub(crate) fn fit_card(app: AppHandle, card: Option<PageRect>) {
    platform::fit_card(&app, card.map(Rect::from));
}

/// In a page, from its top left corner.
#[derive(Clone, Copy, Debug, Deserialize, Type)]
pub(crate) struct PageRect {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
}

impl From<PageRect> for Rect {
    fn from(
        PageRect {
            x,
            y,
            width,
            height,
        }: PageRect,
    ) -> Self {
        Self {
            x,
            y,
            width,
            height,
        }
    }
}
