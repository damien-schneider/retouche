use serde::Serialize;
use specta::Type;

use crate::speech::ListenError;

#[derive(Clone, Debug, PartialEq, Serialize, Type)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum RecorderState {
    Idle {
        problem: Option<RecorderProblem>,
    },
    /// The first time in a language of the system, it is downloaded: from 0 to 1.
    Preparing {
        download: Option<f64>,
    },
    Recording {
        /// The name of its folder.
        id: String,
        seconds: u32,
        /// Goes up each time there is more to read in its file.
        lines_written: u32,
    },
    /// The last words are being written.
    Stopping,
}

impl RecorderState {
    /// Whether words would be lost by quitting now.
    #[must_use]
    pub const fn is_writing(&self) -> bool {
        matches!(self, Self::Recording { .. } | Self::Stopping)
    }
}

/// Why a recording could not start, or stopped by itself.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum RecorderProblem {
    Disk,
    Language,
    LocalModel,
    Microphone,
    /// Mistral ended it, for the reason it gives.
    Mistral {
        reason: String,
    },
    MistralKeyRefused,
    MistralKeyUnreadable,
    MistralUnreachable,
    Speech,
}

impl From<ListenError> for RecorderProblem {
    fn from(error: ListenError) -> Self {
        match error {
            ListenError::Microphone(_) => Self::Microphone,
            ListenError::KeyRefused => Self::MistralKeyRefused,
            ListenError::Unreachable => Self::MistralUnreachable,
            ListenError::Stopped(reason) => Self::Mistral { reason },
            ListenError::System(_) => Self::Speech,
        }
    }
}
