use super::{CopiedText, SelectedText};
use crate::recording::{CodeLines, Place, PointedApp, RecordingEvent, Selection};

/// Turns what is selected at each look into the selections worth keeping.
#[derive(Debug, Default)]
pub struct SelectionTrail {
    current: Option<Candidate>,
    growing: Option<Growing>,
    last_app: Option<PointedApp>,
    selections: u32,
}

#[derive(Debug, Eq, PartialEq)]
struct Candidate {
    text: String,
    app: PointedApp,
    /// The same words can be on other lines.
    code: Option<CodeLines>,
}

#[derive(Debug)]
struct Growing {
    selected: Candidate,
    since_ms: u64,
}

impl SelectionTrail {
    /// Call it on every look: a selection counts once two in a row find it the same. Until then it
    /// may be growing.
    pub fn saw(
        &mut self,
        selected: SelectedText,
        place: Place,
        at_ms: u64,
    ) -> Option<RecordingEvent> {
        self.last_app = Some(place.app.clone());
        let text = match selected {
            SelectedText::Hidden => return None,
            SelectedText::Nothing => return self.clear(&place.app, at_ms),
            SelectedText::Text(text) => text,
        };
        let candidate = Candidate {
            text,
            app: place.app.clone(),
            code: None,
        };
        let growing = self.growing.take();
        if self.current.as_ref() == Some(&candidate) {
            return None;
        }
        match growing {
            Some(growing) if growing.selected == candidate => {
                let text = candidate.text;
                let selected = CopiedText { text, code: None };
                self.keep(selected, place, growing.since_ms)
            }
            _ => {
                self.growing = Some(Growing {
                    selected: candidate,
                    since_ms: at_ms,
                });
                None
            }
        }
    }

    /// A copy is only made once the mouse has let go: what it finds is whole.
    pub fn copied(
        &mut self,
        copy: Option<CopiedText>,
        place: Place,
        at_ms: u64,
    ) -> Option<RecordingEvent> {
        let Some(copy) = copy else {
            return self.clear(&place.app, at_ms);
        };
        self.keep(copy, place, at_ms)
    }

    /// What the person copied since the last look, in an app that hides its selection. Call it
    /// before `saw` for the same look.
    pub fn copied_by_hand(
        &mut self,
        copy: CopiedText,
        place: Place,
        at_ms: u64,
    ) -> Option<RecordingEvent> {
        // Copied before a switch, it comes from the app before.
        let has_stayed = self.last_app.as_ref() == Some(&place.app);
        if has_stayed {
            self.keep(copy, place, at_ms)
        } else {
            None
        }
    }

    /// `None` for the one kept already.
    fn keep(&mut self, selected: CopiedText, place: Place, at_ms: u64) -> Option<RecordingEvent> {
        let CopiedText { text, code } = selected;
        self.growing = None;
        let candidate = Candidate {
            text: text.clone(),
            app: place.app.clone(),
            code: code.clone(),
        };
        if self.current.as_ref() == Some(&candidate) {
            return None;
        }
        self.current = Some(candidate);
        self.selections += 1;
        Some(RecordingEvent::Selected(Selection {
            id: format!("s{}", self.selections),
            at_ms,
            text,
            place,
            code,
        }))
    }

    /// Another app says nothing about this one: its selection is still on screen.
    fn clear(&mut self, app: &PointedApp, at_ms: u64) -> Option<RecordingEvent> {
        self.growing = None;
        self.current.take_if(|current| current.app == *app)?;
        Some(RecordingEvent::Deselected { at_ms })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn place(app: &str) -> Place {
        Place {
            app: PointedApp {
                name: app.into(),
                ..PointedApp::default()
            },
            ..Place::default()
        }
    }

    fn copy(text: &str) -> CopiedText {
        CopiedText {
            text: text.into(),
            code: None,
        }
    }

    fn titled(app: &str, window: &str) -> Place {
        Place {
            window: Some(window.into()),
            ..place(app)
        }
    }

    fn text(text: &str) -> SelectedText {
        SelectedText::Text(text.into())
    }

    fn outline(event: Option<RecordingEvent>) -> Option<String> {
        Some(match event? {
            RecordingEvent::Selected(kept) => {
                format!("{} {} at {}", kept.id, kept.text, kept.at_ms)
            }
            RecordingEvent::Deselected { at_ms } => format!("gone at {at_ms}"),
            other => format!("{other:?}"),
        })
    }

    fn trail_with(kept: &str, app: &str) -> SelectionTrail {
        let mut trail = SelectionTrail::default();
        trail.saw(text(kept), place(app), 0);
        trail.saw(text(kept), place(app), 500);
        trail
    }

    #[test]
    fn selections_start_once_they_stop_growing_from_when_they_were_first_whole() {
        let mut trail = SelectionTrail::default();
        assert_eq!(trail.saw(text("err"), place("Terminal"), 0), None);
        assert_eq!(trail.saw(text("error"), place("Terminal"), 500), None);
        let kept = trail.saw(text("error"), place("Terminal"), 1000);
        assert_eq!(outline(kept).unwrap(), "s1 error at 500");
    }

    #[test]
    fn selections_are_told_once_even_when_the_title_of_their_window_changes() {
        let mut trail = trail_with("error", "Terminal");
        for (window, at_ms) in [("bun test", 2000), ("zsh", 2500)] {
            let seen = trail.saw(text("error"), titled("Terminal", window), at_ms);
            assert_eq!(seen, None);
        }
    }

    #[test]
    fn selections_outlast_a_switch_to_another_app_and_end_when_cleared_in_their_own() {
        let mut trail = trail_with("error", "Terminal");
        assert_eq!(trail.saw(SelectedText::Nothing, place("Dia"), 2000), None);
        assert_eq!(trail.saw(SelectedText::Hidden, place("Zed"), 2500), None);
        let gone = trail.saw(SelectedText::Nothing, place("Terminal"), 3000);
        assert_eq!(outline(gone).unwrap(), "gone at 3000");
        let still_gone = trail.saw(SelectedText::Nothing, place("Terminal"), 3500);
        assert_eq!(still_gone, None);
    }

    #[test]
    fn selections_start_at_once_from_a_copy_and_end_with_a_click_that_selects_nothing() {
        let mut trail = SelectionTrail::default();
        let kept = trail.copied(Some(copy("let a")), place("Zed"), 100);
        assert_eq!(outline(kept).unwrap(), "s1 let a at 100");
        assert_eq!(trail.saw(SelectedText::Hidden, place("Zed"), 500), None);
        let gone = trail.copied(None, place("Zed"), 900);
        assert_eq!(outline(gone).unwrap(), "gone at 900");
    }

    #[test]
    fn selections_come_once_from_what_is_copied_by_hand_in_the_app_it_was_copied_in() {
        let mut trail = SelectionTrail::default();
        trail.saw(SelectedText::Nothing, place("Dia"), 0);
        // Copied in Dia, just before the switch.
        let before = trail.copied_by_hand(copy("let a"), place("Zed"), 500);
        assert_eq!(before, None);
        trail.saw(SelectedText::Hidden, place("Zed"), 500);
        let kept = trail.copied_by_hand(copy("let a"), place("Zed"), 1000);
        assert_eq!(outline(kept).unwrap(), "s1 let a at 1000");
        let again = trail.copied_by_hand(copy("let a"), place("Zed"), 1500);
        assert_eq!(again, None);
    }

    #[test]
    fn the_same_words_copied_on_other_lines_are_another_selection() {
        let mut trail = SelectionTrail::default();
        let on_line = |line| CopiedText {
            code: Some(CodeLines {
                file: "/code/cart.ts".into(),
                first_line: line,
                last_line: line,
            }),
            ..copy("return total;")
        };
        trail.copied(Some(on_line(3)), place("Zed"), 0);
        let other = trail.copied(Some(on_line(9)), place("Zed"), 500);
        assert_eq!(outline(other).unwrap(), "s2 return total; at 500");
    }
}
