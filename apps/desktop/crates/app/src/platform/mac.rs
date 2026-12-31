use std::cell::OnceCell;
use std::sync::Arc;
use std::sync::atomic::AtomicPtr;
use std::sync::mpsc;

use objc2::MainThreadMarker;
use retouche_core::geometry::Rect;
use retouche_core::pointing::Outline;
use retouche_core::senses::Senses;
use retouche_core::speech::SystemSpeech;
use retouche_mac::surface::{self, HostedPage, Surfaces, TranscriptAction};
use retouche_mac::{AppleSpeech, MacSenses};
use tauri::{ActivationPolicy, AppHandle, Builder, Manager, WebviewWindow, Wry};

use crate::controls::{OnScreen, Reading};
use crate::pages;
use crate::retouche::Retouche;

pub(crate) use retouche_mac::Permission;
pub(crate) use retouche_mac::surface::Appearance as Places;
pub(crate) use retouche_mac::system::{app_icon, is_alive, open_web_page};

/// The windows of Tauri, before macOS draws around them.
#[derive(Debug)]
pub(crate) struct Pages {
    pub(crate) bar: WebviewWindow,
    pub(crate) captions: WebviewWindow,
    pub(crate) transcript: WebviewWindow,
}

thread_local! {
    /// Set on the main thread, the only one that can touch a window.
    static SURFACES: OnceCell<Surfaces> = const { OnceCell::new() };
}

pub(crate) fn senses() -> Arc<dyn Senses> {
    Arc::new(MacSenses::new())
}

pub(crate) fn system_speech() -> Arc<dyn SystemSpeech> {
    Arc::new(AppleSpeech)
}

/// As it starts, Retouche leaves the app the person works in where it is.
pub(crate) fn start_behind(builder: Builder<Wry>) -> Builder<Wry> {
    builder.activate_ignoring_other_apps(false)
}

pub(crate) fn stay_out_of_the_dock(app: &AppHandle) -> tauri::Result<()> {
    app.set_activation_policy(ActivationPolicy::Accessory)
}

/// Call it on the main thread, as the app starts.
pub(crate) fn start(app: &AppHandle, pages: &Pages, places: Places) -> tauri::Result<()> {
    let mtm = MainThreadMarker::new().ok_or(tauri::Error::WindowNotFound)?;
    let hosted = surface::Pages {
        bar: hosted(&pages.bar, mtm)?,
        captions: hosted(&pages.captions, mtm)?,
        transcript: hosted(&pages.transcript, mtm)?,
    };
    SURFACES.with(|surfaces| {
        let surfaces = surfaces.get_or_init(|| Surfaces::new(&hosted, places, mtm));
        follow_transcript(app, surfaces, mtm);
    });
    let app = app.clone();
    surface::on_screens_changed(move || with_surfaces(&app, Surfaces::screens_changed));
    Ok(())
}

/// macOS resizes it by itself, and draws its buttons.
fn follow_transcript(app: &AppHandle, surfaces: &Surfaces, mtm: MainThreadMarker) {
    let asked = app.clone();
    surfaces.on_transcript_action(move |action| act(&asked, action), mtm);
    let resized = app.clone();
    surfaces.on_transcript_resized(move || with_surfaces(&resized, Surfaces::transcript_resized));
    let minimized = app.clone();
    surfaces.on_transcript_minimized(move || pages::show(&minimized, OnScreen::Bar));
}

fn act(app: &AppHandle, action: TranscriptAction) {
    let retouche = app.state::<Retouche>();
    match action {
        TranscriptAction::NewConversation => pages::begin_conversation(app),
        TranscriptAction::ShowExactText => retouche.read_as(Reading::ExactText),
        TranscriptAction::ShowTimeline => retouche.read_as(Reading::Timeline),
        TranscriptAction::ToggleList => retouche.toggle_list(),
    }
}

fn hosted(page: &WebviewWindow, mtm: MainThreadMarker) -> tauri::Result<HostedPage> {
    let (tell, told) = mpsc::channel();
    page.with_webview(move |view| {
        let found = (
            AtomicPtr::new(view.ns_window()),
            AtomicPtr::new(view.inner()),
        );
        // Nobody waits any more once this function has returned.
        let _ = tell.send(found);
    })?;
    // Already there: on the main thread, Tauri calls the above right away.
    let (window, web_view) = told.recv().map_err(|_| tauri::Error::WebviewNotFound)?;
    // SAFETY: Both are alive for as long as the window, which nothing closes.
    let hosted = unsafe { HostedPage::new(window.into_inner(), web_view.into_inner(), mtm) };
    hosted.ok_or(tauri::Error::WebviewNotFound)
}

pub(crate) fn fit_bar(app: &AppHandle, width: f64, height: f64) {
    with_surfaces(app, move |surfaces, mtm| {
        surfaces.fit_bar(width, height, mtm);
    });
}

pub(crate) fn fit_card(app: &AppHandle, card: Option<Rect>) {
    with_surfaces(app, move |surfaces, _| surfaces.fit_card(card));
}

pub(crate) fn let_bar_take_keyboard(app: &AppHandle, takes: bool) {
    with_surfaces(app, move |surfaces, _| {
        surfaces.let_bar_take_keyboard(takes);
    });
}

pub(crate) fn let_conversation_start(app: &AppHandle, can: bool) {
    with_surfaces(app, move |surfaces, _| surfaces.let_conversation_start(can));
}

pub(crate) fn show(app: &AppHandle, on_screen: OnScreen) {
    with_surfaces(
        app,
        match on_screen {
            OnScreen::Nothing => Surfaces::put_away,
            OnScreen::Bar => Surfaces::show_bar_alone,
            OnScreen::Transcript => Surfaces::open_transcript,
        },
    );
}

pub(crate) fn fit_list(app: &AppHandle, width: f64) {
    with_surfaces(app, move |surfaces, _| surfaces.fit_list(width));
}

pub(crate) fn ask_permission(app: &AppHandle, permission: Permission) {
    permission.ask();
    with_surfaces(app, move |surfaces, _| surfaces.guide_to(permission));
}

pub(crate) fn show_captions(app: &AppHandle, has_words: bool) {
    with_surfaces(app, move |surfaces, mtm| {
        surfaces.show_captions(has_words, mtm);
    });
}

pub(crate) fn show_outline(app: &AppHandle, outline: Option<Outline>) {
    with_surfaces(app, move |surfaces, mtm| {
        surfaces.show_outline(outline, mtm);
    });
}

/// Call it on the main thread, as the window tells it moved.
pub(crate) fn bar_moved() {
    SURFACES.with(|surfaces| surfaces.get().map(Surfaces::bar_moved));
}

/// The same.
pub(crate) fn transcript_moved() {
    SURFACES.with(|surfaces| surfaces.get().map(Surfaces::transcript_moved));
}

/// `None` before the bar is shown, and on any thread but the main one.
pub(crate) fn places() -> Option<Places> {
    SURFACES.with(|surfaces| surfaces.get().map(Surfaces::appearance))
}

fn with_surfaces(app: &AppHandle, act: impl FnOnce(&Surfaces, MainThreadMarker) + Send + 'static) {
    let done = app.run_on_main_thread(move || {
        SURFACES.with(|surfaces| {
            if let (Some(surfaces), Some(mtm)) = (surfaces.get(), MainThreadMarker::new()) {
                act(surfaces, mtm);
            }
        });
    });
    if let Err(error) = done {
        tracing::error!(%error, "the app is closing");
    }
}
