use serde::Serialize;
use serde_json::json;
use tokio_tungstenite::tungstenite::http::HeaderValue;
use tokio_tungstenite::tungstenite::http::header::InvalidHeaderValue;

use crate::speech::{SAMPLE_RATE, SpokenLanguages};

/// Also in
/// `packages/retouche/src/server/voice/transcribers/transcriber-presets.ts`.
const MODEL: &str = "voxtral-mini-transcribe-realtime-3-1";

/// Where a Voxtral model listens. Mistral's own API and llama.cpp name the same messages differently.
#[derive(Clone, Debug)]
pub struct VoxtralServer {
    pub(super) address: String,
    pub(super) authorization: Option<HeaderValue>,
    /// Sent before any audio.
    pub(super) settings: Option<String>,
    pub(super) audio_type: &'static str,
    pub(super) end: &'static str,
}

impl VoxtralServer {
    pub(super) fn mistral(
        api: &str,
        key: &str,
        spoken: &SpokenLanguages,
    ) -> Result<Self, InvalidHeaderValue> {
        let mut authorization = HeaderValue::from_str(&format!("Bearer {key}"))?;
        // So that no log shows it.
        authorization.set_sensitive(true);
        Ok(Self {
            address: websocket(&format!(
                "{api}/audio/transcriptions/realtime?model={MODEL}"
            )),
            authorization: Some(authorization),
            settings: Some(mistral_settings(spoken)),
            audio_type: "input_audio.append",
            end: r#"{"type":"input_audio.end"}"#,
        })
    }

    pub(super) fn llama(address: &str) -> Self {
        Self {
            address: websocket(&format!("{address}/v1/realtime?intent=transcription")),
            authorization: None,
            settings: None,
            audio_type: "input_audio_buffer.append",
            end: r#"{"type":"input_audio_buffer.commit","final":true}"#,
        }
    }
}

#[derive(Serialize)]
struct MistralSession<'a> {
    audio_format: AudioFormat,
    target_streaming_delay_ms: u32,
    /// Mistral refuses it beside `languages`, which takes two or more.
    #[serde(skip_serializing_if = "Option::is_none")]
    language: Option<&'a str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    languages: Option<&'a [&'a str]>,
}

#[derive(Serialize)]
struct AudioFormat {
    encoding: &'static str,
    sample_rate: u32,
}

fn mistral_settings(spoken: &SpokenLanguages) -> String {
    let codes = spoken.codes();
    let (language, languages) = match codes.as_slice() {
        [] => (None, None),
        [only] => (Some(*only), None),
        several => (None, Some(several)),
    };
    let session = MistralSession {
        audio_format: AudioFormat {
            encoding: "pcm_s16le",
            sample_rate: SAMPLE_RATE,
        },
        target_streaming_delay_ms: 480,
        language,
        languages,
    };
    json!({ "type": "session.update", "session": session }).to_string()
}

/// `https` as `wss`.
fn websocket(address: &str) -> String {
    address.replacen("http", "ws", 1)
}
