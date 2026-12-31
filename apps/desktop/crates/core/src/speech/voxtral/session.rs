use std::time::Duration;

use base64::Engine;
use base64::prelude::BASE64_STANDARD;
use futures_util::stream::{SplitSink, SplitStream};
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use tokio::net::TcpStream;
use tokio::time::{sleep, timeout};
use tokio_tungstenite::tungstenite::client::IntoClientRequest;
use tokio_tungstenite::tungstenite::http::header::AUTHORIZATION;
use tokio_tungstenite::tungstenite::{Error, Message};
use tokio_tungstenite::{MaybeTlsStream, WebSocketStream, connect_async_with_config};

use super::VoxtralServer;
use crate::speech::{AudioPiece, ListenError};

const OPEN_LIMIT: Duration = Duration::from_secs(10);
const PAUSES_BETWEEN_TRIES: [Duration; 3] = [
    Duration::from_millis(300),
    Duration::from_secs(1),
    Duration::from_secs(2),
];

type Socket = WebSocketStream<MaybeTlsStream<TcpStream>>;

/// Opens one connection to a Voxtral model, for one sentence. Dropping its two sides closes it.
///
/// Tries again when the network drops for a moment: the audio waits meanwhile.
pub(super) async fn open_session(
    server: &VoxtralServer,
) -> Result<(AudioSide<'_>, WordsSide), ListenError> {
    for pause in PAUSES_BETWEEN_TRIES {
        match connect(server).await {
            Err(ListenError::Unreachable) => sleep(pause).await,
            opened_or_refused => return opened_or_refused,
        }
    }
    connect(server).await
}

pub(super) async fn connect(
    server: &VoxtralServer,
) -> Result<(AudioSide<'_>, WordsSide), ListenError> {
    timeout(OPEN_LIMIT, greet(server))
        .await
        .unwrap_or(Err(ListenError::Unreachable))
}

async fn greet(server: &VoxtralServer) -> Result<(AudioSide<'_>, WordsSide), ListenError> {
    let mut request = (&server.address)
        .into_client_request()
        .map_err(|error| why_gone(&error))?;
    if let Some(authorization) = &server.authorization {
        request
            .headers_mut()
            .insert(AUTHORIZATION, authorization.clone());
    }
    let sends_at_once = true;
    let (socket, _) = connect_async_with_config(request, None, sends_at_once)
        .await
        .map_err(|error| why_gone(&error))?;
    let (sink, stream) = socket.split();
    let mut audio = AudioSide { server, sink };
    let mut words = WordsSide { stream };
    words.wait_until_opened().await?;
    if let Some(settings) = server.settings {
        audio.send_text(settings.to_owned()).await?;
    }
    Ok((audio, words))
}

/// A refusal answers the request that opens the connection.
fn why_gone(error: &Error) -> ListenError {
    let Error::Http(refusal) = error else {
        return ListenError::Unreachable;
    };
    match refusal.status().as_u16() {
        401 | 403 => ListenError::KeyRefused,
        status if status >= 400 => {
            ListenError::Stopped(format!("it answered with status {status}"))
        }
        _ => ListenError::Unreachable,
    }
}

pub(super) struct AudioSide<'a> {
    server: &'a VoxtralServer,
    sink: SplitSink<Socket, Message>,
}

impl AudioSide<'_> {
    pub(super) async fn send(&mut self, piece: &AudioPiece) -> Result<(), ListenError> {
        self.send_text(audio_message(self.server.audio_type, &piece.samples))
            .await
    }

    /// No more audio: the last words come, then `next_words` returns `None`.
    pub(super) async fn end(&mut self) -> Result<(), ListenError> {
        self.send_text(self.server.end.to_owned()).await
    }

    async fn send_text(&mut self, message: String) -> Result<(), ListenError> {
        self.sink
            .send(Message::text(message))
            .await
            .map_err(|error| why_gone(&error))
    }
}

fn audio_message(audio_type: &str, samples: &[i16]) -> String {
    let bytes: Vec<u8> = samples
        .iter()
        .flat_map(|sample| sample.to_le_bytes())
        .collect();
    let mut message = format!(r#"{{"type":"{audio_type}","audio":""#);
    BASE64_STANDARD.encode_string(&bytes, &mut message);
    message.push_str(r#""}"#);
    message
}

pub(super) struct WordsSide {
    stream: SplitStream<Socket>,
}

impl WordsSide {
    /// The next piece of text, with its own spaces. It never corrects an earlier one.
    pub(super) async fn next_words(&mut self) -> Result<Option<String>, ListenError> {
        loop {
            match self.next_event().await? {
                VoxtralEvent::MistralWords { text } => return Ok(Some(text)),
                VoxtralEvent::LlamaWords { delta } => return Ok(Some(delta)),
                VoxtralEvent::Finished => return Ok(None),
                VoxtralEvent::Opened | VoxtralEvent::Other => {}
                VoxtralEvent::Failed { error } => return Err(ListenError::Stopped(error.message)),
            }
        }
    }

    async fn wait_until_opened(&mut self) -> Result<(), ListenError> {
        loop {
            match self.next_event().await? {
                VoxtralEvent::Opened => return Ok(()),
                VoxtralEvent::Failed { error } => return Err(ListenError::Stopped(error.message)),
                _ => {}
            }
        }
    }

    async fn next_event(&mut self) -> Result<VoxtralEvent, ListenError> {
        match self.stream.next().await {
            Some(Ok(Message::Text(event))) => serde_json::from_str(&event)
                .map_err(|_| ListenError::Stopped("its answer can't be read".to_owned())),
            Some(Ok(_)) => Ok(VoxtralEvent::Other),
            Some(Err(error)) => Err(why_gone(&error)),
            None => Err(ListenError::Unreachable),
        }
    }
}

#[derive(Deserialize)]
#[serde(tag = "type")]
enum VoxtralEvent {
    #[serde(rename = "session.created")]
    Opened,
    #[serde(rename = "transcription.text.delta")]
    MistralWords {
        #[serde(default)]
        text: String,
    },
    #[serde(rename = "conversation.item.input_audio_transcription.delta")]
    LlamaWords {
        #[serde(default)]
        delta: String,
    },
    #[serde(
        rename = "transcription.done",
        alias = "conversation.item.input_audio_transcription.completed"
    )]
    Finished,
    #[serde(rename = "error")]
    Failed {
        #[serde(default)]
        error: Failure,
    },
    #[serde(other)]
    Other,
}

#[derive(Deserialize)]
struct Failure {
    message: String,
}

impl Default for Failure {
    fn default() -> Self {
        Self {
            message: "it gave no reason".to_owned(),
        }
    }
}
