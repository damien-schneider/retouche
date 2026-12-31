use std::collections::VecDeque;

use super::AudioPiece;

const SILENCE_MS: u64 = 700;
/// How much louder than the room a voice is, at least. Closer than that, nobody can tell them
/// apart.
const VOICE_ABOVE_ROOM: f32 = 4.0;
/// Below it, every silence is as good as another.
const QUIETEST: f32 = 0.003;

/// Tells when someone starts and stops talking, from how loud each piece of audio is.
///
/// Left alone, a transcriber holds a sentence until a long pause, several of them in a row at
/// times. Cut where one ends, it takes 0.1 s, and an agent asked about "this button" finds the
/// words already there.
#[derive(Debug, Default)]
pub struct SentenceBounds {
    /// Since the last sentence ended, and no longer than the window.
    recent: VecDeque<Piece>,
}

#[derive(Clone, Copy, Debug)]
struct Piece {
    level: f32,
    ms: u64,
}

impl SentenceBounds {
    pub const WINDOW_MS: u64 = 4000;

    /// True once per sentence, when the silence after it has lasted.
    pub fn has_ended(&mut self, piece: &AudioPiece) -> bool {
        self.recent.push_back(Piece {
            level: piece.level.max(QUIETEST),
            ms: piece.ms(),
        });
        self.drop_before_window();
        let has_ended = self
            .level_between_room_and_voice()
            .is_some_and(|limit| self.silence_ms(limit) >= SILENCE_MS);
        if has_ended {
            self.recent.clear();
        }
        has_ended
    }

    /// How long ago the voice started, within the window. `None` before anyone talks.
    #[must_use]
    pub fn voice_ms(&self) -> Option<u64> {
        let limit = self.level_between_room_and_voice()?;
        let since_voice = self.recent.iter().skip_while(|piece| piece.level < limit);
        Some(since_voice.map(|piece| piece.ms).sum())
    }

    fn silence_ms(&self, limit: f32) -> u64 {
        let silence = self.recent.iter().rev();
        silence
            .take_while(|piece| piece.level < limit)
            .map(|piece| piece.ms)
            .sum()
    }

    /// `None` while only one of the two was heard.
    fn level_between_room_and_voice(&self) -> Option<f32> {
        let levels = || self.recent.iter().map(|piece| piece.level);
        let room = levels().reduce(f32::min)?;
        let voice = levels().reduce(f32::max)?;
        (voice >= room * VOICE_ABOVE_ROOM).then(|| (room * voice).sqrt())
    }

    fn drop_before_window(&mut self) {
        let mut held_ms: u64 = self.recent.iter().map(|piece| piece.ms).sum();
        while held_ms > Self::WINDOW_MS
            && let Some(oldest) = self.recent.pop_front()
        {
            held_ms -= oldest.ms;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// When a sentence ended, in ms, for levels that last 100 ms each.
    fn ends(levels: &[f32]) -> Vec<u64> {
        let mut bounds = SentenceBounds::default();
        let mut at_ms = 0;
        let mut ends = Vec::new();
        for level in levels {
            at_ms += 100;
            let piece = AudioPiece {
                samples: vec![0; 1600],
                level: *level,
            };
            if bounds.has_ended(&piece) {
                ends.push(at_ms);
            }
        }
        ends
    }

    #[test]
    fn a_sentence_ends_once_700_ms_into_the_silence_whatever_the_noise_of_the_room() {
        for noise in [0.0, 0.002, 0.02] {
            let room = [noise; 10];
            let levels = [room, [0.2; 10], room, room].concat();
            assert_eq!(ends(&levels), [2700], "{noise}");
        }
    }

    #[test]
    fn it_ends_when_the_talking_started_with_the_recording_before_the_room_was_heard() {
        let voice = [
            0.09, 0.19, 0.12, 0.16, 0.16, 0.24, 0.12, 0.11, 0.16, 0.18, 0.05, 0.14, 0.09,
        ];
        assert_eq!(ends(&[&voice[..], &[0.0; 12]].concat()), [2000]);
    }

    #[test]
    fn it_goes_on_through_the_short_gaps_between_words() {
        assert_eq!(ends(&[0.2, 0.2, 0.0, 0.0, 0.0, 0.0].repeat(3)), [0; 0]);
    }

    #[test]
    fn there_is_none_before_anyone_talks() {
        assert_eq!(ends(&[0.001; 50]), [0; 0]);
    }
}
