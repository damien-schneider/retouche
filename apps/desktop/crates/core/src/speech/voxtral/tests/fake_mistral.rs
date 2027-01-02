use std::time::Duration;

use base64::Engine;
use base64::prelude::BASE64_STANDARD;
use futures_util::{SinkExt, StreamExt};
use serde_json::{Value, json};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::watch;
use tokio::time::timeout;
use tokio_tungstenite::accept_async;
use tokio_tungstenite::tungstenite::Message;

/// Only reached by a test that would hang.
pub(super) const PATIENCE: Duration = Duration::from_secs(5);

/// Text the server sends once it has heard this much of its session.
#[derive(Clone, Copy)]
pub(super) struct Reply {
    pub(super) after_ms: u64,
    pub(super) text: &'static str,
}

#[derive(Clone, Copy)]
pub(super) enum Ending {
    Done,
    Error(&'static str),
    /// It never answers the end of the audio.
    Silence,
}

#[derive(Clone)]
pub(super) struct Script {
    pub(super) replies: Vec<Reply>,
    pub(super) ending: Ending,
}

#[derive(Clone, Debug, Default)]
pub(super) struct Session {
    pub(super) heard_ms: u64,
    /// The types of what it received.
    pub(super) messages: Vec<String>,
    /// What it was asked before any audio.
    pub(super) settings: Value,
}

/// Speaks the realtime API of Mistral on this computer: one session per script.
pub(super) struct FakeMistral {
    pub(super) api: String,
    sessions: watch::Receiver<Vec<Session>>,
}

impl FakeMistral {
    /// The first `dropped` connections end before they open.
    pub(super) async fn start(dropped: usize, scripts: Vec<Script>) -> Self {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let api = format!("http://{}/v1", listener.local_addr().unwrap());
        let (told, sessions) = watch::channel(Vec::new());
        tokio::spawn(async move {
            for _ in 0..dropped {
                drop(listener.accept().await.unwrap());
            }
            for script in scripts {
                let (connection, _) = listener.accept().await.unwrap();
                told.send_modify(|sessions| sessions.push(Session::default()));
                serve(connection, script, &told).await;
            }
        });
        Self { api, sessions }
    }

    pub(super) fn sessions(&self) -> Vec<Session> {
        self.sessions.borrow().clone()
    }

    /// Returns once the last session is as `is_there` wants it.
    pub(super) async fn wait_for(&self, is_there: impl Fn(&Session) -> bool + Send + Sync) {
        let mut sessions = self.sessions.clone();
        let waited = sessions.wait_for(|sessions| sessions.last().is_some_and(&is_there));
        timeout(PATIENCE, waited).await.unwrap().unwrap();
    }
}

async fn serve(connection: TcpStream, script: Script, told: &watch::Sender<Vec<Session>>) {
    let mut socket = accept_async(connection).await.unwrap();
    let mut answers = vec![json!({ "type": "session.created" })];
    let mut replies = script.replies.into_iter().peekable();
    let mut heard_ms = 0;
    loop {
        for answer in std::mem::take(&mut answers) {
            let _ = socket.send(Message::text(answer.to_string())).await;
        }
        let Some(Ok(message)) = socket.next().await else {
            return;
        };
        let Ok(message) = serde_json::from_str::<Value>(message.to_text().unwrap()) else {
            continue;
        };
        let kind = message["type"].as_str().unwrap().to_owned();
        if let Some(audio) = message["audio"].as_str() {
            heard_ms += BASE64_STANDARD.decode(audio).unwrap().len() as u64 / 32;
        }
        let has_ended = kind == "input_audio.end";
        while let Some(reply) = replies.next_if(|reply| has_ended || reply.after_ms <= heard_ms) {
            answers.push(json!({ "type": "transcription.text.delta", "text": reply.text }));
        }
        if has_ended {
            answers.extend(ending(script.ending));
        }
        told.send_modify(|sessions| {
            let session = sessions.last_mut().unwrap();
            session.heard_ms = heard_ms;
            session.messages.push(kind);
            if let Some(settings) = message.get("session") {
                session.settings = settings.clone();
            }
        });
    }
}

fn ending(ending: Ending) -> Option<Value> {
    match ending {
        Ending::Done => Some(json!({ "type": "transcription.done", "text": "" })),
        Ending::Error(message) => {
            Some(json!({ "type": "error", "error": { "message": message, "code": 1 } }))
        }
        Ending::Silence => None,
    }
}

/// Answers every request with one status. Returns its address, as the one of an API.
pub(super) async fn answer_with(status: &'static str) -> String {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let api = format!("http://{}/v1", listener.local_addr().unwrap());
    tokio::spawn(async move {
        loop {
            let (mut connection, _) = listener.accept().await.unwrap();
            let mut request = Vec::new();
            while !request.ends_with(b"\r\n\r\n") {
                request.push(connection.read_u8().await.unwrap());
            }
            let answer =
                format!("HTTP/1.1 {status}\r\ncontent-length: 0\r\nconnection: close\r\n\r\n");
            let _ = connection.write_all(answer.as_bytes()).await;
        }
    });
    api
}
