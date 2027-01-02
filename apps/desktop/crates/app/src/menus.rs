//! The menus, drawn by the system.

mod spoken;

use retouche_core::recorder::RecorderState;
use retouche_core::speech::{Hearing, SpeechLanguage, SpokenLanguages};
use serde::Deserialize;
use specta::Type;
use tauri::menu::{
    CheckMenuItem, CheckMenuItemBuilder, IsMenuItem, Menu, MenuBuilder, MenuEvent, MenuItem,
    MenuItemBuilder, PredefinedMenuItem, Submenu, SubmenuBuilder,
};
use tauri::{AppHandle, LogicalPosition, Manager, WebviewWindow, Wry};

use self::spoken::spoken_menu;
use crate::controls::{Controls, OnScreen, RetoucheView, Transcriber, name, way_in_menu};
use crate::retouche::Retouche;
use crate::{agent, pages};

#[derive(Clone, Debug, Eq, PartialEq)]
enum Choice {
    CopyPrompt,
    ForgetMistralKey,
    HearWith(String),
    NewConversation,
    Quit,
    Record,
    ShowBar,
    SpeakAnyLanguage,
    Stop,
    ToggleList,
    ToggleSpokenLanguage(String),
    ToggleTranscript,
    TranscribeWith(Transcriber),
}

const HEAR_WITH: &str = "hear-with:";
const SPEAK: &str = "speak:";

impl Choice {
    fn id(&self) -> String {
        match self {
            Self::CopyPrompt => "copy-prompt".into(),
            Self::ForgetMistralKey => "forget-mistral-key".into(),
            Self::HearWith(id) => format!("{HEAR_WITH}{id}"),
            Self::NewConversation => "new-conversation".into(),
            Self::Quit => "quit".into(),
            Self::Record => "record".into(),
            Self::ShowBar => "show-bar".into(),
            Self::SpeakAnyLanguage => "speak-any-language".into(),
            Self::Stop => "stop".into(),
            Self::ToggleList => "toggle-list".into(),
            Self::ToggleSpokenLanguage(code) => format!("{SPEAK}{code}"),
            Self::ToggleTranscript => "toggle-transcript".into(),
            Self::TranscribeWith(Transcriber::Apple) => "transcribe-with-apple".into(),
            Self::TranscribeWith(Transcriber::Mistral) => "transcribe-with-mistral".into(),
        }
    }

    /// `None` for what the system does by itself, such as Copy.
    fn of(id: &str) -> Option<Self> {
        if let Some(hearing) = id.strip_prefix(HEAR_WITH) {
            return Some(Self::HearWith(hearing.to_owned()));
        }
        if let Some(code) = id.strip_prefix(SPEAK) {
            return Some(Self::ToggleSpokenLanguage(code.to_owned()));
        }
        [
            Self::CopyPrompt,
            Self::ForgetMistralKey,
            Self::NewConversation,
            Self::Quit,
            Self::Record,
            Self::ShowBar,
            Self::SpeakAnyLanguage,
            Self::Stop,
            Self::ToggleList,
            Self::ToggleTranscript,
            Self::TranscribeWith(Transcriber::Apple),
            Self::TranscribeWith(Transcriber::Mistral),
        ]
        .into_iter()
        .find(|choice| choice.id() == id)
    }
}

#[expect(clippy::needless_pass_by_value, reason = "Tauri gives it away")]
pub(crate) fn choose(app: &AppHandle, event: MenuEvent) {
    let retouche = app.state::<Retouche>();
    match Choice::of(event.id().as_ref()) {
        Some(Choice::CopyPrompt) => {
            agent::copy_prompt(app);
        }
        Some(Choice::ForgetMistralKey) => {
            let app = app.clone();
            tauri::async_runtime::spawn_blocking(move || {
                app.state::<Retouche>().forget_mistral_key();
            });
        }
        Some(Choice::HearWith(id)) => retouche.hear_with(&id),
        Some(Choice::NewConversation) => pages::begin_conversation(app),
        Some(Choice::Quit) => app.exit(0),
        Some(Choice::Record) => retouche.record(),
        Some(Choice::ShowBar) => pages::show(app, OnScreen::Bar),
        Some(Choice::SpeakAnyLanguage) => retouche.speak(SpokenLanguages::default()),
        Some(Choice::Stop) => retouche.recorder.stop(),
        Some(Choice::ToggleList) => retouche.toggle_list(),
        Some(Choice::ToggleSpokenLanguage(code)) => retouche.toggle_spoken_language(&code),
        Some(Choice::ToggleTranscript) => pages::toggle_transcript(app),
        Some(Choice::TranscribeWith(transcriber)) => retouche.transcribe_with(transcriber),
        None => {}
    }
}

/// Never seen, as Retouche has no menu bar of its own: it gives the pages their shortcuts.
pub(crate) fn app_menu(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let edit = SubmenuBuilder::new(app, "Edit")
        .undo()
        .redo()
        .separator()
        .cut()
        .copy()
        .paste()
        .select_all()
        .build()?;
    let retouche = SubmenuBuilder::new(app, "Retouche")
        .item(&quit(app)?)
        .build()?;
    let new_conversation =
        MenuItemBuilder::with_id(Choice::NewConversation.id(), "New Conversation")
            .accelerator("Cmd+N")
            .build(app)?;
    let file = SubmenuBuilder::new(app, "File")
        .item(&new_conversation)
        .build()?;
    let window = SubmenuBuilder::new(app, "Window")
        .close_window()
        .minimize()
        .build()?;
    let toggle_list =
        MenuItemBuilder::with_id(Choice::ToggleList.id(), "Show or Hide Conversations")
            .accelerator("Ctrl+Cmd+S")
            .build(app)?;
    let view = SubmenuBuilder::new(app, "View")
        .item(&toggle_list)
        .build()?;
    MenuBuilder::new(app)
        .items(&[&retouche, &file, &edit, &view, &window])
        .build()
}

/// The bar again, for the keyboard: under the icon of the menu bar, and under a right click.
pub(crate) fn whole_menu(
    app: &AppHandle,
    view: &RetoucheView,
    controls: &Controls,
) -> tauri::Result<Menu<Wry>> {
    let mut menu = MenuBuilder::new(app);
    match view.recorder {
        RecorderState::Idle { .. } => {
            let record = MenuItemBuilder::with_id(Choice::Record.id(), "Record")
                .enabled(view.can_record)
                .build(app)?;
            let hearings = with_all(
                SubmenuBuilder::new(app, "Transcribe With"),
                &hearing_items(app, controls)?,
            );
            menu = menu
                .item(&record)
                .item(&copy_prompt(app)?)
                .item(&hearings.build()?);
        }
        RecorderState::Recording { .. } => {
            menu = menu
                .text(Choice::Stop.id(), "Stop")
                .item(&copy_prompt(app)?);
        }
        RecorderState::Preparing { .. } | RecorderState::Stopping => {}
    }
    if controls.on_screen == OnScreen::Nothing {
        menu = menu.text(Choice::ShowBar.id(), "Show Bar");
    }
    let transcript = if view.transcript.is_open {
        "Hide Transcript"
    } else {
        "Show Transcript"
    };
    let leave = if view.is_quitting {
        MenuItemBuilder::new("Quitting…")
            .enabled(false)
            .build(app)?
    } else {
        quit(app)?
    };
    menu = menu
        .text(Choice::ToggleTranscript.id(), transcript)
        .separator()
        .item(&leave);
    menu.build()
}

/// On the left of the orb.
pub(crate) fn transcriber_menu(
    app: &AppHandle,
    _: &RetoucheView,
    controls: &Controls,
) -> tauri::Result<Menu<Wry>> {
    let mut menu = MenuBuilder::new(app);
    let picked = controls.hearing.as_ref().map(Transcriber::of);
    for transcriber in Transcriber::ALL {
        if !ways(controls, transcriber).is_empty() {
            let choice = Choice::TranscribeWith(transcriber);
            let item = CheckMenuItemBuilder::with_id(choice.id(), transcriber.name())
                .checked(picked == Some(transcriber))
                .build(app)?;
            menu = menu.item(&item);
        }
    }
    if controls.has_mistral_key {
        menu = menu.separator().item(&forget_mistral_key(app)?);
    }
    menu.build()
}

/// On its right.
pub(crate) fn ways_menu(
    app: &AppHandle,
    _: &RetoucheView,
    controls: &Controls,
) -> tauri::Result<Menu<Wry>> {
    let mut menu = MenuBuilder::new(app);
    let picked = controls.hearing.as_ref().map(Transcriber::of);
    for hearing in picked.map_or_else(Vec::new, |picked| ways(controls, picked)) {
        menu = menu.item(&hearing_item(
            app,
            &hearing,
            way_in_menu(&hearing),
            controls,
        )?);
    }
    if let Some(spoken) = spoken_menu(app, controls)? {
        menu = menu.separator().item(&spoken);
    }
    menu.build()
}

fn ways(controls: &Controls, transcriber: Transcriber) -> Vec<Hearing> {
    controls
        .choices
        .as_ref()
        .map_or_else(Vec::new, |choices| choices.ways(transcriber))
}

type Item = Box<dyn IsMenuItem<Wry>>;

/// The languages of the system are in a menu of their own: some fifty lines would push Mistral out of
/// sight.
fn hearing_items(app: &AppHandle, controls: &Controls) -> tauri::Result<Vec<Item>> {
    let title = MenuItemBuilder::new("Any language")
        .enabled(false)
        .build(app)?;
    let mut items: Vec<Item> = vec![Box::new(title)];
    let Some(choices) = &controls.choices else {
        return Ok(items);
    };
    for hearing in &choices.multilingual {
        items.push(Box::new(hearing_item(
            app,
            hearing,
            name(hearing),
            controls,
        )?));
    }
    if let Some(spoken) = spoken_menu(app, controls)? {
        items.push(Box::new(spoken));
    }
    if !choices.languages.is_empty() {
        items.push(Box::new(languages_menu(app, &choices.languages, controls)?));
    }
    if controls.has_mistral_key {
        items.push(Box::new(PredefinedMenuItem::separator(app)?));
        items.push(Box::new(forget_mistral_key(app)?));
    }
    Ok(items)
}

fn languages_menu(
    app: &AppHandle,
    languages: &[SpeechLanguage],
    controls: &Controls,
) -> tauri::Result<Submenu<Wry>> {
    let items = languages
        .iter()
        .cloned()
        .map(|language| {
            let hearing = Hearing::System(language);
            let item = hearing_item(app, &hearing, name(&hearing), controls)?;
            Ok(Box::new(item) as Item)
        })
        .collect::<tauri::Result<Vec<_>>>()?;
    with_all(SubmenuBuilder::new(app, "One language, with Apple"), &items).build()
}

fn hearing_item(
    app: &AppHandle,
    hearing: &Hearing,
    text: &str,
    controls: &Controls,
) -> tauri::Result<CheckMenuItem<Wry>> {
    let choice = Choice::HearWith(hearing.id().to_owned());
    CheckMenuItemBuilder::with_id(choice.id(), text)
        .checked(controls.hearing.as_ref() == Some(hearing))
        .build(app)
}

fn with_all<'m>(
    menu: SubmenuBuilder<'m, Wry, AppHandle>,
    items: &[Item],
) -> SubmenuBuilder<'m, Wry, AppHandle> {
    items
        .iter()
        .fold(menu, |menu, item| menu.item(item.as_ref()))
}

fn forget_mistral_key(app: &AppHandle) -> tauri::Result<MenuItem<Wry>> {
    MenuItemBuilder::with_id(Choice::ForgetMistralKey.id(), "Forget Mistral Key").build(app)
}

fn copy_prompt(app: &AppHandle) -> tauri::Result<MenuItem<Wry>> {
    MenuItemBuilder::with_id(Choice::CopyPrompt.id(), "Copy Prompt for Your Agent").build(app)
}

fn quit(app: &AppHandle) -> tauri::Result<MenuItem<Wry>> {
    MenuItemBuilder::with_id(Choice::Quit.id(), "Quit Retouche")
        .accelerator("CmdOrCtrl+Q")
        .build(app)
}

/// In a page, from its top left corner.
#[derive(Clone, Copy, Debug, Deserialize, Type)]
pub(crate) struct PagePoint {
    x: f64,
    y: f64,
}

type MakeMenu = fn(&AppHandle, &RetoucheView, &Controls) -> tauri::Result<Menu<Wry>>;

/// Returns once it is closed.
pub(crate) fn pop_up(window: &WebviewWindow, make: MakeMenu, below: PagePoint) -> Result<(), ()> {
    let app = window.app_handle();
    let retouche = app.state::<Retouche>();
    let controls = retouche.controls().borrow().clone();
    let place = LogicalPosition::new(below.x, below.y);
    make(app, &retouche.view(), &controls)
        .and_then(|menu| window.popup_menu_at(&menu, place))
        .map_err(|error| tracing::error!(%error, "the menu can't be shown"))
}

#[cfg(test)]
mod tests {
    use super::{Choice, Transcriber};

    #[test]
    fn a_choice_is_found_by_the_id_it_gives() {
        for choice in [
            Choice::NewConversation,
            Choice::Quit,
            Choice::Record,
            Choice::HearWith("fr-FR".into()),
            Choice::SpeakAnyLanguage,
            Choice::ToggleSpokenLanguage("fr".into()),
            Choice::TranscribeWith(Transcriber::Apple),
            Choice::TranscribeWith(Transcriber::Mistral),
        ] {
            assert_eq!(Choice::of(&choice.id()), Some(choice));
        }
        assert_eq!(Choice::of("copy"), None);
    }
}
