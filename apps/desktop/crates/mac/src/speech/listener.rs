use futures_util::FutureExt;
use futures_util::future::{self, BoxFuture};
use retouche_core::recording::{Utterance, Word};
use retouche_core::senses::MicrophoneMissing;
use retouche_core::speech::{AudioPieces, Heard, ListenError, Listener, SentenceBounds};
use tokio::sync::mpsc::UnboundedSender;

use super::bridge::{TimedWord, Told, Transcriber, Transcript};

#[derive(Debug)]
pub(super) struct AppleListener {
    language: String,
}

impl AppleListener {
    pub(super) const fn new(language: String) -> Self {
        Self { language }
    }

    async fn listen_to_all(
        self,
        mut audio: AudioPieces,
        tell: UnboundedSender<Heard>,
    ) -> Result<(), ListenError> {
        let mut start_ms = 0;
        loop {
            let sentence = self.hear_sentence(&mut audio, start_ms, &tell).await?;
            start_ms += sentence.ms;
            match sentence.ending {
                Ending::Sentence => {}
                Ending::Audio => return Ok(()),
                Ending::Microphone(missing) => return Err(missing.into()),
            }
        }
    }

    /// Told where a sentence ends, a transcriber settles it at once, but often hears "...." in the
    /// next one. So each sentence gets its own. The audio waits in its channel between two, some
    /// 50 ms.
    async fn hear_sentence(
        &self,
        audio: &mut AudioPieces,
        start_ms: u64,
        tell: &UnboundedSender<Heard>,
    ) -> Result<Sentence, ListenError> {
        let (transcriber, transcripts) = Transcriber::open(&self.language);
        let passing = pass_sentence(audio, &transcriber).map(Ok);
        let telling = tell_transcripts(transcripts, start_ms, tell);
        let (sentence, ()) = future::try_join(passing, telling).await?;
        Ok(sentence)
    }
}

impl Listener for AppleListener {
    fn listen(
        self: Box<Self>,
        audio: AudioPieces,
        tell: UnboundedSender<Heard>,
    ) -> BoxFuture<'static, Result<(), ListenError>> {
        self.listen_to_all(audio, tell).boxed()
    }
}

struct Sentence {
    ending: Ending,
    ms: u64,
}

enum Ending {
    Audio,
    Microphone(MicrophoneMissing),
    Sentence,
}

async fn pass_sentence(audio: &mut AudioPieces, transcriber: &Transcriber) -> Sentence {
    let mut bounds = SentenceBounds::default();
    let mut ms = 0;
    let ending = loop {
        match audio.recv().await {
            None => break Ending::Audio,
            Some(Err(missing)) => break Ending::Microphone(missing),
            Some(Ok(piece)) => {
                transcriber.push(&piece.samples);
                ms += piece.ms();
                if bounds.has_ended(&piece) {
                    break Ending::Sentence;
                }
            }
        }
    };
    // Also after a microphone that failed: what was said before that is kept.
    transcriber.finish();
    Sentence { ending, ms }
}

async fn tell_transcripts(
    mut transcripts: Told<Transcript>,
    start_ms: u64,
    tell: &UnboundedSender<Heard>,
) -> Result<(), ListenError> {
    let mut is_speaking = false;
    while let Some(transcript) = transcripts.recv().await {
        let transcript = transcript.map_err(ListenError::System)?;
        let Some(heard) = heard_in(transcript, start_ms, is_speaking) else {
            continue;
        };
        is_speaking = matches!(heard, Heard::Speaking(_));
        // Nobody left to tell: the audio ends too, and this with it.
        let _ = tell.send(heard);
    }
    Ok(())
}

/// `None` for what changes nothing: a silence, after a silence.
fn heard_in(transcript: Transcript, start_ms: u64, is_speaking: bool) -> Option<Heard> {
    if transcript.is_final {
        said(transcript.words, start_ms)
            .map(Heard::Said)
            .or_else(|| is_speaking.then_some(Heard::Quiet))
    } else {
        (!transcript.text.is_empty()).then_some(Heard::Speaking(transcript.text))
    }
}

/// `None` when there is no word.
fn said(words: Vec<TimedWord>, start_ms: u64) -> Option<Utterance> {
    let end_ms = words.iter().map(|word| word.end_ms).max()?;
    let pieces = words
        .into_iter()
        .map(|word| Word {
            at_ms: start_ms + word.start_ms,
            text: word.text,
        })
        .collect();
    Utterance::from_pieces(pieces, start_ms + end_ms)
}
