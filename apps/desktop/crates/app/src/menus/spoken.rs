use retouche_core::speech::SpokenLanguages;
use tauri::menu::{CheckMenuItemBuilder, Submenu, SubmenuBuilder};
use tauri::{AppHandle, Wry};

use super::Choice;
use crate::controls::{Controls, takes_spoken_languages};

/// `None` for a transcriber that can't be told. Its title says what is picked without opening it.
pub(super) fn spoken_menu(
    app: &AppHandle,
    controls: &Controls,
) -> tauri::Result<Option<Submenu<Wry>>> {
    if !controls
        .hearing
        .as_ref()
        .is_some_and(takes_spoken_languages)
    {
        return Ok(None);
    }
    let any = CheckMenuItemBuilder::with_id(Choice::SpeakAnyLanguage.id(), "Any")
        .checked(controls.spoken.picked().is_empty())
        .build(app)?;
    let mut menu = SubmenuBuilder::new(app, spoken_title(&controls.spoken))
        .item(&any)
        .separator();
    for language in SpokenLanguages::known() {
        let choice = Choice::ToggleSpokenLanguage(language.code.to_owned());
        let item = CheckMenuItemBuilder::with_id(choice.id(), language.name)
            .checked(controls.spoken.picked().contains(language))
            .enabled(controls.spoken.can_pick(*language))
            .build(app)?;
        menu = menu.item(&item);
    }
    menu.build().map(Some)
}

fn spoken_title(spoken: &SpokenLanguages) -> String {
    if spoken.picked().is_empty() {
        return "Languages You Speak: Any".into();
    }
    let names: Vec<_> = spoken.picked().iter().map(|one| one.name).collect();
    format!("Languages You Speak: {}", names.join(", "))
}
