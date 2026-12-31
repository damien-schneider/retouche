use unicode_segmentation::UnicodeSegmentation;

use crate::pointing::ScreenNode;
use crate::pointing::roles::{TEXT_AREA, ancestry, is_field, is_page};

/// xterm.js, in VS Code and most web terminals, draws its text and says nothing of what is selected
/// in it.
const WEB_TERMINAL_CLASS: &str = "xterm-helper-textarea";

/// What an app answers when asked for the text selected in it.
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum SelectedText {
    Text(String),
    Nothing,
    /// It can't tell, as Zed. Only a copy finds out.
    Hidden,
}

impl SelectedText {
    /// Enough for a long error or a whole function. An agent reads the rest in its file.
    pub const MAX_CHARACTERS: usize = 4000;

    /// Nothing when blank, and cut when endless.
    #[must_use]
    pub fn from_answer(text: Option<&str>) -> Self {
        let Some(text) = text.filter(|text| !text.trim().is_empty()) else {
            return Self::Nothing;
        };
        let kept = text
            .grapheme_indices(true)
            .nth(Self::MAX_CHARACTERS)
            .and_then(|(end, _)| text.get(..end));
        Self::Text(kept.map_or_else(|| text.to_owned(), |kept| format!("{kept}…")))
    }
}

/// An element that can hold selected text.
pub trait SelectableNode: ScreenNode {
    fn selected_text(&self) -> SelectedText;
    /// For the root of a web page: what is selected anywhere in it.
    fn selected_text_in_page(&self) -> SelectedText;
}

/// What is selected around the element that has the keyboard.
#[must_use]
pub fn selected_text_around(focused: &impl SelectableNode) -> SelectedText {
    // It holds passwords, searches and addresses, and selects them by itself when it gets the
    // keyboard.
    if is_one_line_field(&focused.role()) {
        return SelectedText::Nothing;
    }
    if is_web_terminal(focused) {
        return SelectedText::Hidden;
    }
    let selected = focused.selected_text();
    if matches!(selected, SelectedText::Text(_)) {
        return selected;
    }
    // The keyboard can be in the composer of a chat while an answer is selected above it.
    ancestry(focused.clone())
        .find(|(_, role)| is_page(role))
        .map_or(selected, |(page, _)| page.selected_text_in_page())
}

fn is_one_line_field(role: &str) -> bool {
    is_field(role) && role != TEXT_AREA
}

fn is_web_terminal(node: &impl ScreenNode) -> bool {
    node.classes()
        .iter()
        .any(|class| class == WEB_TERMINAL_CLASS)
}

#[cfg(test)]
mod tests {
    use url::Url;

    use super::*;
    use crate::geometry::Rect;

    #[derive(Clone)]
    struct FakeNode {
        role: &'static str,
        class: Option<&'static str>,
        selected: SelectedText,
        in_page: SelectedText,
        parent: Option<Box<Self>>,
    }

    impl ScreenNode for FakeNode {
        fn role(&self) -> String {
            self.role.into()
        }
        fn name(&self) -> Option<String> {
            None
        }
        fn value(&self) -> Option<String> {
            None
        }
        fn dom_id(&self) -> Option<String> {
            None
        }
        fn classes(&self) -> Vec<String> {
            self.class.map(Into::into).into_iter().collect()
        }
        fn frame(&self) -> Rect {
            Rect::default()
        }
        fn url(&self) -> Option<Url> {
            None
        }
        fn states(&self) -> Vec<&'static str> {
            Vec::new()
        }
        fn parent(&self) -> Option<Self> {
            self.parent.as_deref().cloned()
        }
        fn children(&self) -> Vec<Self> {
            Vec::new()
        }
    }

    impl SelectableNode for FakeNode {
        fn selected_text(&self) -> SelectedText {
            self.selected.clone()
        }
        fn selected_text_in_page(&self) -> SelectedText {
            self.in_page.clone()
        }
    }

    fn node(role: &'static str, selected: SelectedText) -> FakeNode {
        FakeNode {
            role,
            class: None,
            selected,
            in_page: SelectedText::Nothing,
            parent: None,
        }
    }

    fn in_page_where(in_page: SelectedText, node: FakeNode) -> FakeNode {
        let page = FakeNode {
            in_page,
            ..self::node("web area", SelectedText::Nothing)
        };
        FakeNode {
            parent: Some(Box::new(page)),
            ..node
        }
    }

    fn text(text: &str) -> SelectedText {
        SelectedText::Text(text.into())
    }

    #[test]
    fn is_what_the_element_with_the_keyboard_says_in_a_terminal_or_an_editor() {
        let terminal = node("text area", text("error"));
        assert_eq!(selected_text_around(&terminal), text("error"));
    }

    #[test]
    fn is_found_in_the_page_while_the_keyboard_is_in_an_empty_composer() {
        let composer = node("text area", SelectedText::Nothing);
        let composer = in_page_where(text("an answer"), composer);
        assert_eq!(selected_text_around(&composer), text("an answer"));
    }

    #[test]
    fn is_never_what_a_field_of_one_line_holds_even_in_a_page() {
        for role in [
            "text field",
            "secure text field",
            "search field",
            "combo box",
        ] {
            let field = in_page_where(text("hunter2"), node(role, text("hunter2")));
            assert_eq!(
                selected_text_around(&field),
                SelectedText::Nothing,
                "{role}"
            );
        }
    }

    #[test]
    fn is_hidden_in_an_app_that_cannot_tell_and_in_a_terminal_drawn_in_a_page() {
        let window = node("window", SelectedText::Hidden);
        assert_eq!(selected_text_around(&window), SelectedText::Hidden);

        let terminal = FakeNode {
            class: Some(WEB_TERMINAL_CLASS),
            ..node("text area", SelectedText::Nothing)
        };
        let terminal = in_page_where(SelectedText::Nothing, terminal);
        assert_eq!(selected_text_around(&terminal), SelectedText::Hidden);
    }

    #[test]
    fn is_nothing_when_blank_and_cut_when_endless() {
        assert_eq!(
            SelectedText::from_answer(Some(" \n")),
            SelectedText::Nothing
        );
        assert_eq!(SelectedText::from_answer(None), SelectedText::Nothing);
        assert_eq!(
            SelectedText::from_answer(Some(&"é".repeat(5000))),
            SelectedText::Text("é".repeat(4000) + "…")
        );
        let whole = "a".repeat(4000);
        assert_eq!(
            SelectedText::from_answer(Some(&whole)),
            SelectedText::Text(whole)
        );
    }
}
