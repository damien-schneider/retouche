use std::cell::RefCell;
use std::panic::AssertUnwindSafe;
use std::ptr::NonNull;

use block2::RcBlock;
use objc2::exception;
use objc2::rc::Retained;
use objc2::runtime::Bool;
use objc2_avf_audio::{
    AVAudioEngine, AVAudioInputNode, AVAudioPCMBuffer, AVAudioTime,
    AVAudioVoiceProcessingOtherAudioDuckingConfiguration,
    AVAudioVoiceProcessingOtherAudioDuckingLevel,
};
use objc2_foundation::NSError;
use retouche_core::senses::MicrophoneMissing;

use super::cutter::AudioCutter;
use super::track::Track;

const PIECE_SECONDS: f64 = 0.1;

type Tap = dyn Fn(NonNull<AVAudioPCMBuffer>, NonNull<AVAudioTime>);

/// An engine that hears until it is dropped.
pub(super) struct Engine(Retained<AVAudioEngine>);

impl Engine {
    pub(super) fn listening_into(track: &Track) -> Result<Self, MicrophoneMissing> {
        // SAFETY: Nobody else has it yet.
        let engine = Self(unsafe { AVAudioEngine::new() });
        // A device that changes meanwhile is an exception here, and a crash if nobody catches it.
        exception::catch(AssertUnwindSafe(|| engine.listen_into(track))).map_err(|raised| {
            tracing::error!(?raised, "the microphone can't be opened");
            MicrophoneMissing
        })??;
        Ok(engine)
    }

    pub(super) fn is_running(&self) -> bool {
        // SAFETY: The engine stays on the thread that made it.
        unsafe { self.0.isRunning() }
    }

    fn listen_into(&self, track: &Track) -> Result<(), MicrophoneMissing> {
        // SAFETY: The engine stays on the thread that made it, and the tap takes the format its
        // input says it gives.
        unsafe {
            let input = self.0.inputNode();
            cancel_echo(&input);
            let source = input.outputFormatForBus(0);
            if source.sampleRate() <= 0.0 || source.channelCount() == 0 {
                return Err(MicrophoneMissing);
            }
            let cutter = AudioCutter::new(&source).ok_or(MicrophoneMissing)?;
            input.installTapOnBus_bufferSize_format_block(
                0,
                frames_in_piece(source.sampleRate()),
                Some(&source),
                RcBlock::as_ptr(&tap(cutter, track.clone())),
            );
            self.0.prepare();
            self.0.startAndReturnError().map_err(|error| {
                tracing::error!(error = reason(&error), "the microphone can't be opened");
                MicrophoneMissing
            })
        }
    }
}

impl Drop for Engine {
    fn drop(&mut self) {
        // SAFETY: The engine stays on the thread that made it.
        unsafe {
            self.0.inputNode().removeTapOnBus(0);
            self.0.stop();
        }
    }
}

/// Some devices can't. The words are still heard then, with those of the speakers.
fn cancel_echo(input: &AVAudioInputNode) {
    // It turns other sound down. As little as it can: that sound is the call.
    let ducking = AVAudioVoiceProcessingOtherAudioDuckingConfiguration {
        enableAdvancedDucking: Bool::NO,
        duckingLevel: AVAudioVoiceProcessingOtherAudioDuckingLevel::Min,
    };
    // SAFETY: The engine is not started yet, the only time this can change.
    unsafe {
        match input.setVoiceProcessingEnabled_error(true) {
            Ok(()) => input.setVoiceProcessingOtherAudioDuckingConfiguration(ducking),
            Err(error) => tracing::error!(
                error = reason(&error),
                "no echo cancellation on this microphone"
            ),
        }
    }
}

/// The engine calls it on a thread of its own, one buffer after the other.
fn tap(cutter: AudioCutter, track: Track) -> RcBlock<Tap> {
    let cutter = RefCell::new(cutter);
    RcBlock::new(
        move |buffer: NonNull<AVAudioPCMBuffer>, time: NonNull<AVAudioTime>| {
            // SAFETY: Both are alive for the length of the call.
            let (buffer, host_time) = unsafe { (buffer.as_ref(), time.as_ref().hostTime()) };
            let piece = cutter
                .try_borrow_mut()
                .ok()
                .and_then(|mut cutter| cutter.piece_of(buffer));
            match piece {
                Some(piece) => track.add(piece, host_time),
                None => track.expect_gap(),
            }
        },
    )
}

#[expect(
    clippy::cast_possible_truncation,
    clippy::cast_sign_loss,
    reason = "a tenth of a sample rate"
)]
const fn frames_in_piece(sample_rate: f64) -> u32 {
    (sample_rate * PIECE_SECONDS) as u32
}

fn reason(error: &NSError) -> String {
    error.localizedDescription().to_string()
}
