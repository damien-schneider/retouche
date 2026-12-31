use tokio_tungstenite::tungstenite::http::HeaderValue;
use tokio_tungstenite::tungstenite::http::header::InvalidHeaderValue;

/// Also in
/// `packages/retouche/src/server/voice/transcribers/transcriber-presets.ts`.
const MODEL: &str = "voxtral-mini-transcribe-realtime-3-1";
const MISTRAL_SETTINGS: &str = r#"{"type":"session.update","session":{"audio_format":{"encoding":"pcm_s16le","sample_rate":16000},"target_streaming_delay_ms":480}}"#;

/// Where a Voxtral model listens. Mistral's own API and llama.cpp name the same messages differently.
#[derive(Clone, Debug)]
pub struct VoxtralServer {
    pub(super) address: String,
    pub(super) authorization: Option<HeaderValue>,
    /// Sent before any audio.
    pub(super) settings: Option<&'static str>,
    pub(super) audio_type: &'static str,
    pub(super) end: &'static str,
}

impl VoxtralServer {
    pub(super) fn mistral(api: &str, key: &str) -> Result<Self, InvalidHeaderValue> {
        let mut authorization = HeaderValue::from_str(&format!("Bearer {key}"))?;
        // So that no log shows it.
        authorization.set_sensitive(true);
        Ok(Self {
            address: websocket(&format!(
                "{api}/audio/transcriptions/realtime?model={MODEL}"
            )),
            authorization: Some(authorization),
            settings: Some(MISTRAL_SETTINGS),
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

/// `https` as `wss`.
fn websocket(address: &str) -> String {
    address.replacen("http", "ws", 1)
}
