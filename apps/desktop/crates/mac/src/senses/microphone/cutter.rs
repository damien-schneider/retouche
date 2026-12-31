use std::cell::Cell;
use std::ptr::{self, NonNull};
use std::rc::Rc;
use std::slice;

use block2::RcBlock;
use objc2::AnyThread;
use objc2::rc::Retained;
use objc2_avf_audio::{
    AVAudioBuffer, AVAudioCommonFormat, AVAudioConverter, AVAudioConverterInputStatus,
    AVAudioConverterOutputStatus, AVAudioFormat, AVAudioPCMBuffer, AVAudioPacketCount,
};
use objc2_foundation::{NSArray, NSNumber};
use retouche_core::speech::{AudioPiece, SAMPLE_RATE};

type Feed = dyn Fn(AVAudioPacketCount, NonNull<AVAudioConverterInputStatus>) -> *mut AVAudioBuffer;

/// Turns what the microphone gives into what every transcriber takes. One per stretch of audio
/// without a gap.
pub(super) struct AudioCutter {
    converter: Retained<AVAudioConverter>,
    feed: RcBlock<Feed>,
    format: Retained<AVAudioFormat>,
    /// Written over by each piece.
    output: Retained<AVAudioPCMBuffer>,
    /// The buffer being converted. `feed` gives it once, then has no more.
    pending: Rc<Cell<*mut AVAudioBuffer>>,
}

impl AudioCutter {
    pub(super) fn new(source: &AVAudioFormat) -> Option<Self> {
        let format = heard_format()?;
        // SAFETY: Both formats are alive, and nobody else has the converter yet.
        let converter = unsafe {
            let converter = AVAudioConverter::initFromFormat_toFormat(
                AVAudioConverter::alloc(),
                source,
                &format,
            )?;
            // With echo cancellation on, the voice is the first channel. Mixed with the others, the
            // echo is back.
            converter.setChannelMap(&NSArray::from_retained_slice(&[NSNumber::new_i32(0)]));
            converter
        };
        let pending = Rc::new(Cell::new(ptr::null_mut()));
        Some(Self {
            converter,
            feed: feed(Rc::clone(&pending)),
            output: buffer_of(&format, SAMPLE_RATE / 5)?,
            format,
            pending,
        })
    }

    /// `None` when the buffer can't be converted, or holds too little for one sample.
    pub(super) fn piece_of(&mut self, buffer: &AVAudioPCMBuffer) -> Option<AudioPiece> {
        self.make_room_for(buffer)?;
        self.pending
            .set(ptr::from_ref::<AVAudioBuffer>(buffer).cast_mut());
        // SAFETY: `feed` is alive, and gives `buffer`, which is only read, during the call alone.
        let status = unsafe {
            self.converter.convertToBuffer_error_withInputFromBlock(
                &self.output,
                None,
                RcBlock::as_ptr(&self.feed),
            )
        };
        self.pending.set(ptr::null_mut());
        if status == AVAudioConverterOutputStatus::Error {
            return None;
        }
        let samples = samples_of(&self.output);
        (!samples.is_empty()).then(|| AudioPiece {
            samples: samples.to_vec(),
            level: loudness_of(buffer),
        })
    }

    fn make_room_for(&mut self, buffer: &AVAudioPCMBuffer) -> Option<()> {
        // SAFETY: The buffer is only read.
        let (frames, rate) = unsafe { (buffer.frameLength(), buffer.format().sampleRate()) };
        let needed = converted_frames(frames, rate);
        // SAFETY: As above.
        if unsafe { self.output.frameCapacity() } < needed {
            self.output = buffer_of(&self.format, needed)?;
        }
        Some(())
    }
}

/// No data for now, never the end: the next piece goes on from the samples held in the converter.
fn feed(pending: Rc<Cell<*mut AVAudioBuffer>>) -> RcBlock<Feed> {
    RcBlock::new(
        move |_: AVAudioPacketCount, status: NonNull<AVAudioConverterInputStatus>| {
            let buffer = pending.replace(ptr::null_mut());
            let has_data = if buffer.is_null() {
                AVAudioConverterInputStatus::NoDataNow
            } else {
                AVAudioConverterInputStatus::HaveData
            };
            // SAFETY: It is there for the block to write in.
            unsafe { status.write(has_data) };
            buffer
        },
    )
}

fn heard_format() -> Option<Retained<AVAudioFormat>> {
    // SAFETY: It only makes an object.
    unsafe {
        AVAudioFormat::initWithCommonFormat_sampleRate_channels_interleaved(
            AVAudioFormat::alloc(),
            AVAudioCommonFormat::PCMFormatInt16,
            f64::from(SAMPLE_RATE),
            1,
            true,
        )
    }
}

fn buffer_of(format: &AVAudioFormat, frames: u32) -> Option<Retained<AVAudioPCMBuffer>> {
    // SAFETY: The format is alive.
    unsafe {
        AVAudioPCMBuffer::initWithPCMFormat_frameCapacity(AVAudioPCMBuffer::alloc(), format, frames)
    }
}

/// One more than it comes to: the converter can hold a part of a sample from the last piece.
#[expect(
    clippy::cast_possible_truncation,
    clippy::cast_sign_loss,
    reason = "a tenth of a second of samples"
)]
fn converted_frames(frames: u32, sample_rate: f64) -> u32 {
    (f64::from(frames) * f64::from(SAMPLE_RATE) / sample_rate).ceil() as u32 + 1
}

fn samples_of(buffer: &AVAudioPCMBuffer) -> &[i16] {
    // SAFETY: The buffer is 16-bit mono, holds that many samples, and is not written over while
    // they are borrowed.
    unsafe {
        let channels = buffer.int16ChannelData();
        if channels.is_null() {
            return &[];
        }
        slice::from_raw_parts((*channels).as_ptr(), buffer.frameLength() as usize)
    }
}

/// The root mean square of the first channel, from 0 to 1.
#[expect(clippy::cast_precision_loss, reason = "a tenth of a second of samples")]
fn loudness_of(buffer: &AVAudioPCMBuffer) -> f32 {
    // SAFETY: The buffer holds that many samples in each channel, `stride` apart.
    let (voice, stride) = unsafe {
        let channels = buffer.floatChannelData();
        let frames = buffer.frameLength() as usize;
        if channels.is_null() || frames == 0 {
            return 0.0;
        }
        let stride = buffer.stride();
        let values = (frames - 1) * stride + 1;
        (slice::from_raw_parts((*channels).as_ptr(), values), stride)
    };
    let voice = voice.iter().step_by(stride);
    let frames = voice.len() as f32;
    (voice.map(|sample| sample * sample).sum::<f32>() / frames).sqrt()
}

#[cfg(test)]
mod tests {
    use objc2_avf_audio::{AVAudioChannelCount, AVAudioChannelLayout};

    use super::*;

    /// `kAudioChannelLayoutTag_DiscreteInOrder`, the layout of a microphone without its echo.
    const DISCRETE_IN_ORDER: u32 = 147 << 16;

    /// A tenth of a second at 24 kHz, each channel at one value.
    fn buffer(channels: &[f32]) -> Retained<AVAudioPCMBuffer> {
        let count = AVAudioChannelCount::try_from(channels.len()).unwrap();
        // SAFETY: Each channel written has room for the frames.
        unsafe {
            let layout = AVAudioChannelLayout::initWithLayoutTag(
                AVAudioChannelLayout::alloc(),
                DISCRETE_IN_ORDER | count,
            )
            .unwrap();
            let format = AVAudioFormat::initStandardFormatWithSampleRate_channelLayout(
                AVAudioFormat::alloc(),
                24_000.0,
                &layout,
            );
            let buffer = buffer_of(&format, 2400).unwrap();
            buffer.setFrameLength(2400);
            let written = slice::from_raw_parts(buffer.floatChannelData(), channels.len());
            for (channel, value) in written.iter().zip(channels) {
                slice::from_raw_parts_mut(channel.as_ptr(), 2400).fill(*value);
            }
            buffer
        }
    }

    fn cutter(buffer: &AVAudioPCMBuffer) -> AudioCutter {
        // SAFETY: The buffer is only read.
        AudioCutter::new(&*unsafe { buffer.format() }).unwrap()
    }

    #[test]
    fn only_the_voice_is_heard_never_the_channels_that_carry_the_speakers() {
        let buffer = buffer(&[0.0, 0.9, 0.9]);
        let mut cutter = cutter(&buffer);

        for _ in 0..2 {
            let piece = cutter.piece_of(&buffer).unwrap();
            assert!(piece.samples.iter().all(|sample| *sample == 0));
            assert!(piece.level < f32::EPSILON);
        }
    }

    #[test]
    fn each_piece_goes_on_from_the_one_before() {
        let buffer = buffer(&[0.5]);
        let mut cutter = cutter(&buffer);

        let pieces: Vec<_> = (0..10).filter_map(|_| cutter.piece_of(&buffer)).collect();

        let samples: usize = pieces.iter().map(|piece| piece.samples.len()).sum();
        assert!(
            samples.abs_diff(16_000) < 40,
            "{samples} samples in a second"
        );
        assert!((pieces[0].level - 0.5).abs() < 0.001);
        // The first and last samples ring, those of each seam are as flat as the rest.
        let settled: Vec<_> = pieces
            .iter()
            .flat_map(|piece| &piece.samples)
            .skip(200)
            .collect();
        assert!(settled.iter().all(|sample| sample.abs_diff(16_384) < 200));
    }
}
