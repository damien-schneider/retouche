use std::collections::VecDeque;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Duration;

use futures_util::FutureExt;
use futures_util::future::BoxFuture;
use tokio::sync::mpsc::UnboundedSender;
use tokio::time::timeout;

use super::VoxtralServer;
use super::session::{AudioSide, WordsSide, open_session};
use super::spoken_text::SpokenText;
use crate::senses::MicrophoneMissing;
use crate::speech::listener::ms_of;
use crate::speech::{AudioPiece, AudioPieces, Heard, ListenError, Listener, SentenceBounds};

/// Kept from before the voice, so its first sound is whole.
const LEAD_MS: u64 = 300;
const LONGEST_MS: u64 = 60_000;
/// A server gone silent would be waited for without end.
const LAST_WORDS_LIMIT: Duration = Duration::from_secs(10);

/// Hears any language with a Voxtral model.
///
/// Each sentence gets its own session: given two languages in one, the model can skip the second.
/// Nothing is sent while nobody talks.
#[derive(Clone, Debug)]
pub struct VoxtralListener {
    server: VoxtralServer,
}

impl VoxtralListener {
    #[must_use]
    pub const fn new(server: VoxtralServer) -> Self {
        Self { server }
    }

    async fn hear(
        &self,
        audio: AudioPieces,
        tell: &UnboundedSender<Heard>,
    ) -> Result<(), ListenError> {
        let mut pieces = TimedPieces { audio, samples: 0 };
        while let Some(start) = wait_for_voice(&mut pieces).await? {
            self.hear_sentence(start, &mut pieces, tell).await?;
        }
        Ok(())
    }

    async fn hear_sentence(
        &self,
        start: Start,
        pieces: &mut TimedPieces,
        tell: &UnboundedSender<Heard>,
    ) -> Result<(), ListenError> {
        let (mut audio, mut words) = open_session(&self.server).await?;
        let sent_ms = AtomicU64::new(0);
        let mut spoken = SpokenText::said_from(start.voice_at_ms);
        let ended = wait_for_last_words(
            send_sentence(start, pieces, &mut audio, &sent_ms),
            hear_words(&mut words, &mut spoken, &sent_ms, tell),
        )
        .await;
        // The words that came before a failure were said all the same.
        if let Some(heard) = spoken.whole() {
            let _ = tell.send(heard);
        }
        ended
    }
}

impl Listener for VoxtralListener {
    fn listen(
        self: Box<Self>,
        audio: AudioPieces,
        tell: UnboundedSender<Heard>,
    ) -> BoxFuture<'static, Result<(), ListenError>> {
        async move { self.hear(audio, &tell).await }.boxed()
    }
}

struct TimedPiece {
    piece: AudioPiece,
    /// Since the audio started.
    end_ms: u64,
}

struct TimedPieces {
    audio: AudioPieces,
    samples: u64,
}

impl TimedPieces {
    /// `None` once the audio has ended.
    async fn next(&mut self) -> Result<Option<TimedPiece>, MicrophoneMissing> {
        let Some(piece) = self.audio.recv().await.transpose()? else {
            return Ok(None);
        };
        self.samples += piece.samples.len() as u64;
        Ok(Some(TimedPiece {
            piece,
            end_ms: ms_of(self.samples),
        }))
    }
}

struct Start {
    bounds: SentenceBounds,
    pieces: VecDeque<TimedPiece>,
    voice_at_ms: u64,
}

/// `None` when the audio ends first.
async fn wait_for_voice(pieces: &mut TimedPieces) -> Result<Option<Start>, MicrophoneMissing> {
    let mut bounds = SentenceBounds::default();
    let mut held = VecDeque::new();
    while let Some(timed) = pieces.next().await? {
        let end_ms = timed.end_ms;
        bounds.has_ended(&timed.piece);
        held.push_back(timed);
        if let Some(voice_ms) = bounds.voice_ms() {
            let voice_at_ms = end_ms.saturating_sub(voice_ms);
            drop_until(&mut held, voice_at_ms.saturating_sub(LEAD_MS));
            return Ok(Some(Start {
                bounds,
                pieces: held,
                voice_at_ms,
            }));
        }
        drop_until(&mut held, end_ms.saturating_sub(SentenceBounds::WINDOW_MS));
    }
    Ok(None)
}

fn drop_until(held: &mut VecDeque<TimedPiece>, ms: u64) {
    while held.pop_front_if(|timed| timed.end_ms <= ms).is_some() {}
}

/// Ends as soon as the server does, and at most a while after the audio.
async fn wait_for_last_words(
    sending: impl Future<Output = Result<(), ListenError>>,
    hearing: impl Future<Output = Result<(), ListenError>>,
) -> Result<(), ListenError> {
    tokio::pin!(sending, hearing);
    let sent = tokio::select! {
        biased;
        heard = &mut hearing => return heard,
        sent = &mut sending => sent,
    };
    timeout(LAST_WORDS_LIMIT, hearing)
        .await
        .unwrap_or(Err(ListenError::Unreachable))?;
    sent
}

/// Also ends the sentence after a microphone that failed: what was said before that is kept.
async fn send_sentence(
    start: Start,
    pieces: &mut TimedPieces,
    audio: &mut AudioSide<'_>,
    sent_ms: &AtomicU64,
) -> Result<(), ListenError> {
    let sent = send_until_silence(start, pieces, audio, sent_ms).await;
    sent.and(audio.end().await)
}

async fn send_until_silence(
    mut start: Start,
    pieces: &mut TimedPieces,
    audio: &mut AudioSide<'_>,
    sent_ms: &AtomicU64,
) -> Result<(), ListenError> {
    for timed in start.pieces {
        audio.send(&timed.piece).await?;
        sent_ms.store(timed.end_ms, Ordering::Relaxed);
    }
    let mut lasted_ms = 0;
    while lasted_ms < LONGEST_MS
        && let Some(timed) = pieces.next().await?
    {
        audio.send(&timed.piece).await?;
        sent_ms.store(timed.end_ms, Ordering::Relaxed);
        lasted_ms += timed.piece.ms();
        if start.bounds.has_ended(&timed.piece) {
            break;
        }
    }
    Ok(())
}

async fn hear_words(
    words: &mut WordsSide,
    spoken: &mut SpokenText,
    sent_ms: &AtomicU64,
    tell: &UnboundedSender<Heard>,
) -> Result<(), ListenError> {
    while let Some(text) = words.next_words().await? {
        spoken.add(&text, sent_ms.load(Ordering::Relaxed));
        if let Some(heard) = spoken.so_far() {
            let _ = tell.send(heard);
        }
    }
    Ok(())
}
