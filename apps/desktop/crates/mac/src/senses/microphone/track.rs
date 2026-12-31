use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use objc2_avf_audio::AVAudioTime;
use retouche_core::senses::MicrophoneMissing;
use retouche_core::speech::{AudioPiece, SAMPLE_RATE};
use tokio::sync::mpsc::UnboundedSender;

/// A tenth of a second, as the pieces of the microphone.
const SILENCE_SAMPLES: usize = SAMPLE_RATE as usize / 10;

pub(super) type Pieces = UnboundedSender<Result<AudioPiece, MicrophoneMissing>>;

unsafe extern "C" {
    safe fn mach_absolute_time() -> u64;
}

/// Everything heard since the start, one piece right after the other. Silence takes the place of
/// what the microphone missed, so the time of a word is the count of the samples before it.
#[derive(Clone)]
pub(super) struct Track(Arc<Mutex<Heard>>);

struct Heard {
    /// Until there is a start, no sample has a place.
    end: Option<f64>,
    /// While the microphone goes on, its samples are counted: its own times tremble.
    may_have_gap: bool,
    pieces: Option<Pieces>,
}

impl Track {
    pub(super) fn new(pieces: Pieces) -> Self {
        Self(Arc::new(Mutex::new(Heard {
            end: None,
            may_have_gap: true,
            pieces: Some(pieces),
        })))
    }

    pub(super) fn start(&self) {
        self.heard().end = Some(seconds_at(mach_absolute_time()));
    }

    pub(super) fn expect_gap(&self) {
        self.heard().may_have_gap = true;
    }

    /// `host_time` is the time of the first sample, on the clock of the Mac.
    pub(super) fn add(&self, piece: AudioPiece, host_time: u64) {
        self.heard().add(piece, seconds_at(host_time));
    }

    pub(super) fn lose(&self, missing: MicrophoneMissing) {
        let pieces = self.heard().pieces.take();
        if let Some(pieces) = pieces {
            let _ = pieces.send(Err(missing));
        }
    }

    pub(super) fn close(&self) {
        self.heard().pieces = None;
    }

    fn heard(&self) -> MutexGuard<'_, Heard> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

impl Heard {
    fn add(&mut self, mut piece: AudioPiece, at: f64) {
        let (Some(end), Some(pieces)) = (self.end, &self.pieces) else {
            return;
        };
        let mut missing = 0;
        if self.may_have_gap {
            missing = samples_in(at - end);
            let already_heard = samples_in(end - at).min(piece.samples.len());
            piece.samples.drain(..already_heard);
            if piece.samples.is_empty() {
                return;
            }
            self.may_have_gap = false;
        }
        self.end = Some(end + seconds_of(missing + piece.samples.len()));
        // Nobody left to hear is how a recording ends.
        for silence in silences(missing) {
            let _ = pieces.send(Ok(silence));
        }
        let _ = pieces.send(Ok(piece));
    }
}

fn silences(samples: usize) -> impl Iterator<Item = AudioPiece> {
    (0..samples)
        .step_by(SILENCE_SAMPLES)
        .map(move |start| AudioPiece {
            samples: vec![0; SILENCE_SAMPLES.min(samples - start)],
            level: 0.0,
        })
}

fn seconds_at(host_time: u64) -> f64 {
    // SAFETY: It only converts a number.
    unsafe { AVAudioTime::secondsForHostTime(host_time) }
}

#[expect(
    clippy::cast_possible_truncation,
    clippy::cast_sign_loss,
    reason = "none in a time before the start, which is what a float cast gives"
)]
fn samples_in(seconds: f64) -> usize {
    (seconds * f64::from(SAMPLE_RATE)).round() as usize
}

#[expect(
    clippy::cast_precision_loss,
    reason = "exact for thousands of years of samples"
)]
fn seconds_of(samples: usize) -> f64 {
    samples as f64 / f64::from(SAMPLE_RATE)
}

#[cfg(test)]
mod tests {
    use tokio::sync::mpsc::{self, UnboundedReceiver};

    use super::*;

    fn track_from(
        start: f64,
    ) -> (
        Heard,
        UnboundedReceiver<Result<AudioPiece, MicrophoneMissing>>,
    ) {
        let (pieces, heard) = mpsc::unbounded_channel();
        let track = Heard {
            end: Some(start),
            may_have_gap: true,
            pieces: Some(pieces),
        };
        (track, heard)
    }

    fn voice() -> AudioPiece {
        AudioPiece {
            samples: vec![7; 1600],
            level: 0.5,
        }
    }

    fn samples(heard: &mut UnboundedReceiver<Result<AudioPiece, MicrophoneMissing>>) -> Vec<i16> {
        std::iter::from_fn(|| heard.try_recv().ok())
            .flat_map(|piece| piece.unwrap().samples)
            .collect()
    }

    #[test]
    fn silence_fills_the_time_before_the_first_sample() {
        let (mut track, mut heard) = track_from(100.0);

        track.add(voice(), 100.25);

        let samples = samples(&mut heard);
        assert_eq!(samples.len(), 4000 + 1600);
        assert_eq!(samples.iter().position(|sample| *sample != 0), Some(4000));
    }

    #[test]
    fn what_was_heard_before_the_start_is_left_out() {
        let (mut track, mut heard) = track_from(100.0);

        track.add(voice(), 99.0);
        track.add(voice(), 99.95);
        track.add(voice(), 100.05);

        assert_eq!(samples(&mut heard), vec![7; 800 + 1600]);
    }

    #[test]
    fn a_time_that_trembles_cuts_nothing() {
        let (mut track, mut heard) = track_from(100.0);

        for at in [100.0, 100.103, 100.198] {
            track.add(voice(), at);
        }

        assert_eq!(samples(&mut heard), vec![7; 4800]);
    }

    #[test]
    fn a_change_of_device_leaves_a_silence_as_long_as_it_took() {
        let (mut track, mut heard) = track_from(100.0);

        track.add(voice(), 100.0);
        track.may_have_gap = true;
        track.add(voice(), 101.1);

        let samples = samples(&mut heard);
        assert_eq!(samples.len(), 1600 + 16_000 + 1600);
        assert!(samples[1600..17_600].iter().all(|sample| *sample == 0));
    }
}
