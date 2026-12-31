use serde::Deserialize;

use super::SelectedText;
use crate::recording::CodeLines;

/// What a copy found selected, in an app that can't tell it.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CopiedText {
    pub text: String,
    pub code: Option<CodeLines>,
}

/// Reads what a copy put in the clipboard. `zed_metadata` is what Zed adds to it, under the type
/// `zed-metadata`.
#[must_use]
pub fn copied_text(text: Option<&str>, zed_metadata: Option<&[u8]>) -> Option<CopiedText> {
    let SelectedText::Text(text) = SelectedText::from_answer(text) else {
        return None;
    };
    let copies = zed_metadata
        .and_then(|metadata| serde_json::from_slice::<Vec<ZedCopy>>(metadata).ok())
        .unwrap_or_default();
    // With nothing selected, Zed copies the line the cursor is on.
    let is_line_of_cursor = !copies.is_empty() && copies.iter().all(|copy| copy.is_entire_line);
    let code = copies.into_iter().next().and_then(ZedCopy::lines);
    (!is_line_of_cursor).then_some(CopiedText { text, code })
}

/// What Zed says of each selection it copies.
#[derive(Deserialize)]
struct ZedCopy {
    is_entire_line: bool,
    file_path: Option<String>,
    line_range: Option<Rows>,
}

/// Counted from 0.
#[derive(Deserialize)]
struct Rows {
    start: u32,
    end: u32,
}

impl ZedCopy {
    fn lines(self) -> Option<CodeLines> {
        let rows = self.line_range?;
        Some(CodeLines {
            file: self.file_path?,
            first_line: rows.start + 1,
            last_line: rows.end + 1,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_copy_gives_the_text_and_nothing_when_it_is_blank() {
        let copied = CopiedText {
            text: "error".into(),
            code: None,
        };
        assert_eq!(copied_text(Some("error"), None), Some(copied));
        assert_eq!(copied_text(Some(" \n"), None), None);
        assert_eq!(copied_text(None, None), None);
    }

    #[test]
    fn a_copy_knows_the_file_and_the_lines_in_zed_counted_from_1() {
        let metadata = br#"[{"len":13,"is_entire_line":false,"first_line_indent":2,"file_path":"/code/cart.ts","line_range":{"start":11,"end":12}}]"#;
        let copied = CopiedText {
            text: "return total;".into(),
            code: Some(CodeLines {
                file: "/code/cart.ts".into(),
                first_line: 12,
                last_line: 13,
            }),
        };
        assert_eq!(
            copied_text(Some("return total;"), Some(metadata)),
            Some(copied)
        );
    }

    #[test]
    fn a_copy_is_nothing_when_zed_copies_the_line_of_the_cursor_for_want_of_a_selection() {
        let metadata = br#"[{"len":14,"is_entire_line":true,"first_line_indent":2}]"#;
        assert_eq!(copied_text(Some("return total;\n"), Some(metadata)), None);
    }

    #[test]
    fn a_copy_keeps_its_text_when_what_zed_adds_makes_no_sense() {
        let copied = copied_text(Some("let a"), Some(b"{}"));
        assert_eq!(copied.map(|copied| copied.text), Some("let a".into()));
    }
}
