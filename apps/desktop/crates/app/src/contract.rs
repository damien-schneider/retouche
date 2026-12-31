use tauri::Wry;
use tauri_specta::{Builder, ErrorHandlingMode, collect_commands, collect_events};

use crate::commands::{bar, transcript};
use crate::controls::RetoucheView;
use crate::following::{CaptionsChanged, VoiceLevel};
use crate::pages::NewConversation;

/// Everything a page can ask of the app and hear from it.
///
/// `src/app/contract.gen.ts` is made from it by `cargo run --example contract`, and a test fails when
/// the two differ.
#[must_use]
pub fn contract() -> Builder<Wry> {
    Builder::new()
        .commands(collect_commands![
            bar::ask_permission,
            bar::copy_prompt,
            bar::dismiss_notice,
            bar::fit_bar,
            bar::fit_card,
            bar::open_mistral_keys,
            bar::quit,
            bar::read_view,
            bar::record,
            bar::save_mistral_key,
            bar::show_menu,
            bar::show_transcriber_menu,
            bar::show_ways_menu,
            bar::stop,
            bar::toggle_transcript,
            transcript::fit_list,
            transcript::list_recordings,
            transcript::list_width,
            transcript::move_to_trash,
            transcript::open_conversation,
            transcript::pick_theme,
            transcript::read_recording,
        ])
        .events(collect_events![
            CaptionsChanged,
            NewConversation,
            RetoucheView,
            VoiceLevel
        ])
        .disable_serde_phases()
        .error_handling(ErrorHandlingMode::Result)
        // Times and counts: none comes near 2^53, past which a page would round them.
        .dangerously_cast_bigints_to_number()
}

#[cfg(test)]
mod tests {
    use specta_typescript::Typescript;

    use super::contract;

    #[test]
    fn the_types_of_the_pages_are_the_ones_of_the_app() {
        let folder = tempfile::tempdir().unwrap();
        let fresh = folder.path().join("contract.gen.ts");
        contract().export(Typescript::default(), &fresh).unwrap();
        let written = concat!(env!("CARGO_MANIFEST_DIR"), "/../../src/app/contract.gen.ts");
        assert!(
            std::fs::read_to_string(fresh).unwrap() == std::fs::read_to_string(written).unwrap(),
            "they changed: run `bun run types:desktop`"
        );
    }
}
