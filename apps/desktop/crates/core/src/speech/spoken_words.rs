use crate::recording::{Utterance, Word};

impl Utterance {
    /// Joins to the word before it a piece without a letter or a digit: transcribers give a comma or
    /// a period on its own. `None` without any word.
    #[must_use]
    pub fn from_pieces(pieces: Vec<Word>, end_ms: u64) -> Option<Self> {
        let mut words: Vec<Word> = Vec::with_capacity(pieces.len());
        for piece in pieces {
            if is_word(&piece.text) {
                words.push(piece);
            } else if let Some(word) = words.last_mut() {
                word.text.push_str(&piece.text);
            }
        }
        Some(Self {
            end_ms,
            start_ms: words.first()?.at_ms,
            words,
        })
    }
}

fn is_word(piece: &str) -> bool {
    piece.chars().any(char::is_alphanumeric)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pieces(texts: &[(u64, &str)]) -> Vec<Word> {
        let word = |(at_ms, text): &(u64, &str)| Word {
            at_ms: *at_ms,
            text: (*text).to_owned(),
        };
        texts.iter().map(word).collect()
    }

    #[test]
    fn a_mark_on_its_own_joins_the_word_before_it() {
        let heard = pieces(&[
            (100, "…"),
            (200, "Ce"),
            (500, "bouton"),
            (700, "."),
            (800, "€"),
        ]);

        let utterance = Utterance::from_pieces(heard, 900).unwrap();

        assert_eq!(utterance.words, pieces(&[(200, "Ce"), (500, "bouton.€")]));
        assert_eq!((utterance.start_ms, utterance.end_ms), (200, 900));
    }

    #[test]
    fn marks_alone_say_nothing() {
        assert_eq!(
            Utterance::from_pieces(pieces(&[(100, "."), (200, ",")]), 900),
            None
        );
        assert_eq!(Utterance::from_pieces(vec![], 900), None);
    }
}
