use serde::Serialize;
use specta::Type;
use unicode_segmentation::UnicodeSegmentation;

use crate::speech::Heard;

const MAX_LINES: usize = 2;
/// What subtitles keep to, for a line to be read without moving the head.
const MAX_LINE_CHARACTERS: usize = 42;

/// The last words said, in the two lines a person reads at a glance: the one under way, and the one
/// before it.
///
/// A line is cut by its length and never reflows, so a word stays where it was first read.
#[derive(Clone, Debug, Default, Eq, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Captions {
    lines: Vec<CaptionLine>,
    #[serde(skip)]
    sentence: u32,
    #[serde(skip)]
    words_shown: u32,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct CaptionLine {
    pub id: CaptionLineId,
    pub words: Vec<CaptionWord>,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct CaptionLineId {
    pub sentence: u32,
    pub row: u32,
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct CaptionWord {
    /// Its place in the sentence: a word corrected later keeps it.
    pub id: u32,
    pub text: String,
    /// Its place among the words heard at the same instant. The transcriber gives several at once.
    pub arrival: u32,
}

impl Captions {
    #[must_use]
    pub fn lines(&self) -> &[CaptionLine] {
        &self.lines
    }

    pub fn hear(&mut self, heard: &Heard) {
        match heard {
            Heard::Speaking(text) => self.show(text.split_whitespace()),
            Heard::Said(utterance) => {
                self.show(utterance.words.iter().map(|word| word.text.as_str()));
                self.sentence += 1;
                self.words_shown = 0;
            }
            Heard::Quiet => self.show(std::iter::empty()),
        }
    }

    /// In place of what the sentence under way said so far.
    fn show<'a>(&mut self, texts: impl Iterator<Item = &'a str>) {
        let words_before = self.words_shown;
        self.words_shown = 0;
        let words = texts.map(|text| {
            let id = self.words_shown;
            self.words_shown += 1;
            CaptionWord {
                id,
                text: text.to_owned(),
                arrival: id.saturating_sub(words_before),
            }
        });
        let rows = rows_of(words);
        let sentence = self.sentence;
        self.lines.retain(|line| line.id.sentence != sentence);
        self.lines
            .extend((0..).zip(rows).map(|(row, words)| CaptionLine {
                id: CaptionLineId { sentence, row },
                words,
            }));
        let out_of_view = self.lines.len().saturating_sub(MAX_LINES);
        self.lines.drain(..out_of_view);
    }
}

fn rows_of(words: impl Iterator<Item = CaptionWord>) -> Vec<Vec<CaptionWord>> {
    let mut rows: Vec<Vec<CaptionWord>> = Vec::new();
    let mut row_characters = 0;
    for word in words {
        let characters = word.text.graphemes(true).count();
        let lengthened = row_characters + 1 + characters;
        match rows.last_mut() {
            Some(row) if lengthened <= MAX_LINE_CHARACTERS => {
                row.push(word);
                row_characters = lengthened;
            }
            _ => {
                rows.push(vec![word]);
                row_characters = characters;
            }
        }
    }
    rows
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::recording::{Utterance, Word};

    fn said(text: &str) -> Heard {
        let words = text.split(' ').map(|text| Word {
            at_ms: 0,
            text: text.to_owned(),
        });
        Heard::Said(Utterance {
            end_ms: 0,
            start_ms: 0,
            words: words.collect(),
        })
    }

    fn speaking(text: &str) -> Heard {
        Heard::Speaking(text.to_owned())
    }

    fn after(heard: &[Heard]) -> Captions {
        let mut captions = Captions::default();
        for heard in heard {
            captions.hear(heard);
        }
        captions
    }

    fn shown(captions: &Captions) -> Vec<String> {
        let text = |line: &CaptionLine| {
            let words: Vec<_> = line.words.iter().map(|word| word.text.as_str()).collect();
            words.join(" ")
        };
        captions.lines().iter().map(text).collect()
    }

    #[test]
    fn the_sentence_under_way_sits_below_the_one_before_it() {
        let captions = after(&[
            said("Make this button bigger."),
            said("Remove that picture."),
            speaking("And this price"),
        ]);

        assert_eq!(shown(&captions), ["Remove that picture.", "And this price"]);
    }

    #[test]
    fn a_long_sentence_goes_on_below_and_its_end_stays_in_view() {
        let captions = after(&[speaking(
            "I would like this button to be bigger than the other one and to sit on the left of the menu",
        )]);

        assert_eq!(
            shown(&captions),
            ["the other one and to sit on the left of", "the menu"]
        );
    }

    #[test]
    fn a_word_heard_better_later_is_corrected_where_it_stands() {
        let mut captions = after(&[speaking("Make this read")]);
        let before = captions.lines()[0].clone();
        captions.hear(&said("Make this red."));
        let after = &captions.lines()[0];

        assert_eq!(shown(&captions), ["Make this red."]);
        assert_eq!(after.id, before.id);
        let places = |line: &CaptionLine| line.words.iter().map(|word| word.id).collect::<Vec<_>>();
        assert_eq!(places(after), places(&before));
    }

    #[test]
    fn words_that_come_together_appear_one_after_the_other() {
        let captions = after(&[
            speaking("Make this"),
            speaking("Make this button much bigger"),
        ]);

        let arrivals: Vec<_> = captions.lines()[0]
            .words
            .iter()
            .map(|word| word.arrival)
            .collect();
        assert_eq!(arrivals, [0, 0, 0, 1, 2]);
    }

    #[test]
    fn a_noise_that_came_to_no_words_goes_away() {
        let captions = after(&[said("Remove that picture."), speaking("Hum"), Heard::Quiet]);

        assert_eq!(shown(&captions), ["Remove that picture."]);
    }

    #[test]
    fn the_page_gets_the_lines_and_nothing_else() {
        assert_eq!(
            serde_json::to_value(after(&[speaking("Hum")])).unwrap(),
            json!({ "lines": [{
                "id": { "sentence": 0, "row": 0 },
                "words": [{ "id": 0, "text": "Hum", "arrival": 0 }],
            }] })
        );
    }
}
