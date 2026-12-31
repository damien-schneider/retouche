//! The C side of `swift/`: what `Speech` only tells Swift.

use std::ffi::c_void;
use std::ptr::{self, NonNull};
use std::slice;

use retouche_core::speech::SpeechLanguage;
use serde::Deserialize;
use serde::de::DeserializeOwned;
use tokio::sync::mpsc::{self, UnboundedReceiver, UnboundedSender};

/// What Swift tells, in order, until it has nothing more to tell. A failure is the last of it.
pub(super) type Told<T> = UnboundedReceiver<Result<T, String>>;
type Teller<T> = UnboundedSender<Result<T, String>>;

type Tell = unsafe extern "C" fn(*mut c_void, *const u8, usize);
type End = unsafe extern "C" fn(*mut c_void, *const u8, usize);

// Each takes a `Teller` in its box. It is Swift's until `end`, which it calls once, and last.
#[link(name = "retouche_speech", kind = "static")]
unsafe extern "C" {
    fn retouche_speech_languages(only_installed: bool, teller: *mut c_void, tell: Tell, end: End);
    fn retouche_speech_preferred(
        last_picked: *const u8,
        bytes: usize,
        teller: *mut c_void,
        tell: Tell,
        end: End,
    );
    fn retouche_speech_install(
        language: *const u8,
        bytes: usize,
        teller: *mut c_void,
        tell: Tell,
        end: End,
    );
    fn retouche_transcriber_open(
        language: *const u8,
        bytes: usize,
        teller: *mut c_void,
        tell: Tell,
        end: End,
    ) -> NonNull<c_void>;
    fn retouche_transcriber_push(session: NonNull<c_void>, samples: *const i16, count: usize);
    fn retouche_transcriber_finish(session: NonNull<c_void>);
    fn retouche_transcriber_close(session: NonNull<c_void>);
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(super) enum Languages {
    Supported,
    Installed,
}

pub(super) async fn languages(which: Languages) -> Vec<SpeechLanguage> {
    let (teller, mut told) = telling();
    // SAFETY: The teller is given away, with the callbacks of its type.
    unsafe {
        retouche_speech_languages(
            which == Languages::Installed,
            teller,
            tell::<Vec<SpeechLanguage>>,
            end::<Vec<SpeechLanguage>>,
        );
    }
    only_answer(&mut told).await.unwrap_or_default()
}

pub(super) async fn preferred(last_picked: Option<String>) -> Option<SpeechLanguage> {
    let (teller, mut told) = telling();
    let (start, bytes) = last_picked
        .as_deref()
        .map_or((ptr::null(), 0), |id| (id.as_ptr(), id.len()));
    // SAFETY: The teller is given away, with the callbacks of its type. Swift copies the text
    // before it returns.
    unsafe {
        retouche_speech_preferred(
            start,
            bytes,
            teller,
            tell::<Option<SpeechLanguage>>,
            end::<Option<SpeechLanguage>>,
        );
    }
    only_answer(&mut told).await.flatten()
}

/// Tells how far the download is, from 0 to 1. Nothing at all when the language is there.
pub(super) fn install(language: &str) -> Told<f64> {
    let (teller, told) = telling();
    // SAFETY: The teller is given away, with the callbacks of its type. Swift copies the text
    // before it returns.
    unsafe {
        retouche_speech_install(
            language.as_ptr(),
            language.len(),
            teller,
            tell::<f64>,
            end::<f64>,
        );
    }
    told
}

/// What the transcriber heard. Times count from the first sample it was given.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Transcript {
    pub(super) text: String,
    pub(super) is_final: bool,
    pub(super) words: Vec<TimedWord>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct TimedWord {
    pub(super) text: String,
    pub(super) start_ms: u64,
    pub(super) end_ms: u64,
}

/// Hears one sentence. Dropped before it told everything, it is cut short.
pub(super) struct Transcriber(NonNull<c_void>);

// SAFETY: The session is `Sendable` in Swift: any thread can use it.
unsafe impl Send for Transcriber {}
// SAFETY: As above.
unsafe impl Sync for Transcriber {}

impl Transcriber {
    pub(super) fn open(language: &str) -> (Self, Told<Transcript>) {
        let (teller, told) = telling();
        // SAFETY: The teller is given away, with the callbacks of its type. Swift copies the text
        // before it returns.
        let session = unsafe {
            retouche_transcriber_open(
                language.as_ptr(),
                language.len(),
                teller,
                tell::<Transcript>,
                end::<Transcript>,
            )
        };
        (Self(session), told)
    }

    pub(super) fn push(&self, samples: &[i16]) {
        // SAFETY: The session is open until this is dropped. Swift copies the samples before it
        // returns.
        unsafe { retouche_transcriber_push(self.0, samples.as_ptr(), samples.len()) };
    }

    /// No more to hear. What was heard is still told.
    pub(super) fn finish(&self) {
        // SAFETY: The session is open until this is dropped.
        unsafe { retouche_transcriber_finish(self.0) };
    }
}

impl Drop for Transcriber {
    fn drop(&mut self) {
        // SAFETY: The session is open, and nobody can use it after this.
        unsafe { retouche_transcriber_close(self.0) };
    }
}

fn telling<T>() -> (*mut c_void, Told<T>) {
    let (teller, told) = mpsc::unbounded_channel();
    let teller: Box<Teller<T>> = Box::new(teller);
    (Box::into_raw(teller).cast(), told)
}

async fn only_answer<T>(told: &mut Told<T>) -> Option<T> {
    told.recv().await?.ok()
}

/// # Safety
/// `teller` comes from `telling::<T>`, before its `end`. `json` holds that many bytes.
unsafe extern "C" fn tell<T: DeserializeOwned>(teller: *mut c_void, json: *const u8, bytes: usize) {
    // SAFETY: As promised by Swift.
    let (teller, json) = unsafe {
        (
            &*teller.cast::<Teller<T>>(),
            slice::from_raw_parts(json, bytes),
        )
    };
    // Nobody left to tell is how a recording ends.
    let _ = teller.send(serde_json::from_slice(json).map_err(|error| error.to_string()));
}

/// # Safety
/// `teller` comes from `telling::<T>`, and nothing uses it after this. `failure` is null, or holds
/// that many bytes.
unsafe extern "C" fn end<T>(teller: *mut c_void, failure: *const u8, bytes: usize) {
    // SAFETY: As promised by Swift.
    let teller = unsafe { Box::from_raw(teller.cast::<Teller<T>>()) };
    if !failure.is_null() {
        // SAFETY: As promised by Swift.
        let failure = unsafe { slice::from_raw_parts(failure, bytes) };
        let _ = teller.send(Err(String::from_utf8_lossy(failure).into_owned()));
    }
}
