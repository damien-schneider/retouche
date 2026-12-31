use crate::recording::{Utterance, Word};
use crate::speech::Heard;

/// Words put together from pieces of text that bring their own spaces, and can stop in the middle
/// of one.
///
/// The model gives no times, but each word comes about as long after it was said as the first one
/// did.
pub(super) struct SpokenText {
    voice_at_ms: u64,
    delay_ms: Option<u64>,
    words: Vec<Word>,
    end_ms: u64,
    is_between_words: bool,
}

impl SpokenText {
    pub(super) const fn said_from(voice_at_ms: u64) -> Self {
        Self {
            voice_at_ms,
            delay_ms: None,
            words: Vec::new(),
            end_ms: 0,
            is_between_words: true,
        }
    }

    /// `sent_ms` is how far into the recording the model had been given the audio when `text` came.
    pub(super) fn add(&mut self, text: &str, sent_ms: u64) {
        let voice_at_ms = self.voice_at_ms;
        let delay_ms = *self
            .delay_ms
            .get_or_insert_with(|| sent_ms.saturating_sub(voice_at_ms));
        let at_ms = sent_ms.saturating_sub(delay_ms).max(voice_at_ms);
        self.end_ms = self.end_ms.max(at_ms);
        for character in text.chars() {
            if character.is_whitespace() {
                self.is_between_words = true;
            } else {
                self.add_character(character, at_ms);
            }
        }
    }

    /// `None` before the first word.
    pub(super) fn so_far(&self) -> Option<Heard> {
        let texts: Vec<_> = self.words.iter().map(|word| word.text.as_str()).collect();
        (!texts.is_empty()).then(|| Heard::Speaking(texts.join(" ")))
    }

    /// `None` when nothing was ever told of it.
    pub(super) fn whole(self) -> Option<Heard> {
        let was_told = !self.words.is_empty();
        Utterance::from_pieces(self.words, self.end_ms)
            .map(Heard::Said)
            .or_else(|| was_told.then_some(Heard::Quiet))
    }

    fn add_character(&mut self, character: char, at_ms: u64) {
        match self.words.last_mut() {
            Some(word) if !self.is_between_words => word.text.push(character),
            _ => self.words.push(Word {
                at_ms,
                text: character.into(),
            }),
        }
        self.is_between_words = false;
    }
}
