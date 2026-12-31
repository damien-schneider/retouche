use jiff::{SignedDuration, Timestamp};
use tokio::time::Instant;

const SLEEP: SignedDuration = SignedDuration::from_secs(5);

/// The time since a recording started. Started the instant the microphone opened, it is the one its
/// audio counts.
#[derive(Clone, Copy, Debug)]
pub struct RecordingClock {
    started_at: Timestamp,
    start: Instant,
}

impl RecordingClock {
    #[must_use]
    pub fn start() -> Self {
        Self {
            started_at: Timestamp::now(),
            start: Instant::now(),
        }
    }

    #[must_use]
    pub const fn started_at(&self) -> Timestamp {
        self.started_at
    }

    #[must_use]
    pub fn now_ms(&self) -> u64 {
        u64::try_from(self.start.elapsed().as_millis()).unwrap_or(u64::MAX)
    }

    /// On macOS and Linux the clock stands still while the computer sleeps, and real time does not.
    #[must_use]
    pub fn has_slept(&self) -> bool {
        let real = Timestamp::now().duration_since(self.started_at);
        let counted = SignedDuration::try_from(self.start.elapsed()).unwrap_or(SignedDuration::MAX);
        real.saturating_sub(counted) > SLEEP
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn clock_that_missed(asleep: SignedDuration) -> RecordingClock {
        let clock = RecordingClock::start();
        RecordingClock {
            started_at: clock.started_at - asleep,
            ..clock
        }
    }

    #[test]
    fn a_computer_that_slept_is_told_from_one_whose_clock_was_corrected() {
        assert!(clock_that_missed(SignedDuration::from_secs(6)).has_slept());
        assert!(!clock_that_missed(SignedDuration::from_secs(2)).has_slept());
    }
}
