//! The three windows: the bar, the captions and the transcript. The system draws around them.

use serde::Serialize;
use specta::Type;
use tauri::webview::WebviewWindowBuilder;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindow, Window, WindowEvent};
use tauri_specta::Event;

use crate::controls::OnScreen;
use crate::platform::{self, Pages, Places};
use crate::retouche::Retouche;
use crate::settings::Theme;

const BAR: &str = "bar";
const CAPTIONS: &str = "captions";
const TRANSCRIPT: &str = "transcript";

/// Asked for by a button or a shortcut. The page of the transcript, which holds what is read, empties.
#[derive(Clone, Copy, Debug, Event, Serialize, Type)]
pub(crate) struct NewConversation;

pub(crate) fn open(app: &AppHandle) -> tauri::Result<()> {
    let saved = app.state::<Retouche>().settings.get();
    draw_in(app, saved.theme);
    let pages = Pages {
        bar: page(app, BAR)?,
        captions: page(app, CAPTIONS)?,
        transcript: page(app, TRANSCRIPT)?,
    };
    let places = Places {
        bar_foot: saved.bar_foot,
        transcript_size: saved.transcript_size,
    };
    platform::start(app, &pages, places)
}

pub(crate) fn pick_theme(app: &AppHandle, theme: Theme) {
    app.state::<Retouche>().set_theme(theme);
    draw_in(app, theme);
}

/// The pages, the glass and the menus.
fn draw_in(app: &AppHandle, theme: Theme) {
    app.set_theme(match theme {
        Theme::System => None,
        Theme::Light => Some(tauri::Theme::Light),
        Theme::Dark => Some(tauri::Theme::Dark),
    });
}

/// Neither shown nor focused: either would take the keyboard from the app the person works in.
fn page(app: &AppHandle, name: &str) -> tauri::Result<WebviewWindow> {
    WebviewWindowBuilder::new(app, name, WebviewUrl::App(format!("{name}.html").into()))
        .title("Retouche")
        .accept_first_mouse(true)
        .decorations(false)
        .focused(false)
        .resizable(false)
        .shadow(false)
        .transparent(true)
        .visible(false)
        .build()
}

pub(crate) fn begin_conversation(app: &AppHandle) {
    if app.state::<Retouche>().view().can_start_conversation()
        && let Err(error) = NewConversation.emit(app)
    {
        tracing::error!(%error, "the transcript does not know a new conversation is asked for");
    }
}

pub(crate) fn toggle_transcript(app: &AppHandle) {
    show(
        app,
        match app.state::<Retouche>().on_screen() {
            OnScreen::Transcript => OnScreen::Bar,
            OnScreen::Bar | OnScreen::Nothing => OnScreen::Transcript,
        },
    );
}

/// Put away, Retouche is only an icon in the menu bar.
pub(crate) fn come_back(app: &AppHandle) {
    if app.state::<Retouche>().on_screen() == OnScreen::Nothing {
        show(app, OnScreen::Bar);
    }
}

pub(crate) fn show(app: &AppHandle, on_screen: OnScreen) {
    // Called back, it starts afresh, as when the app opens: what was read before is not meant.
    if app.state::<Retouche>().on_screen() == OnScreen::Nothing {
        begin_conversation(app);
    }
    app.state::<Retouche>().set_on_screen(on_screen);
    platform::show(app, on_screen);
}

pub(crate) fn on_window_event(window: &Window, event: &WindowEvent) {
    let app = window.app_handle();
    match (window.label(), event) {
        (BAR, WindowEvent::Moved(_)) => {
            platform::bar_moved();
            remember_places(app);
        }
        (TRANSCRIPT, WindowEvent::Moved(_)) => {
            platform::transcript_moved();
            remember_places(app);
        }
        (TRANSCRIPT, WindowEvent::Resized(_)) => remember_places(app),
        // The page is kept for the next time, and what records goes on.
        (TRANSCRIPT, WindowEvent::CloseRequested { api, .. }) => {
            api.prevent_close();
            show(app, OnScreen::Nothing);
        }
        _ => {}
    }
}

fn remember_places(app: &AppHandle) {
    let Some(places) = platform::places() else {
        return;
    };
    app.state::<Retouche>().settings.change(|saved| {
        saved.bar_foot = places.bar_foot;
        saved.transcript_size = places.transcript_size;
    });
}
