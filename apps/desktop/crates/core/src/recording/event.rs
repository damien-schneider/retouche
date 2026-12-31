use jiff::Timestamp;
use serde::{Serialize, Serializer};

use super::{Moment, Place, Selection, Utterance};
use crate::geometry::Frame;

const VERSION: u32 = 1;

/// One line of a recording's `events.jsonl`.
///
/// `retouche look` reads them with the schema in
/// `packages/retouche/src/server/screen/recording/recording-events.ts`. The two are held together by
/// `__tests__/recording.jsonl` beside it, which the tests of both sides check.
/// Raise `VERSION` when a reader of the old lines would get the new ones wrong.
#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(
    tag = "type",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum RecordingEvent {
    Started {
        #[serde(serialize_with = "to_the_millisecond")]
        at: Timestamp,
        /// The first recording of the conversation it goes on with, which may be deleted by now.
        #[serde(skip_serializing_if = "Option::is_none")]
        continues: Option<String>,
        /// `None` when it is found while listening.
        #[serde(skip_serializing_if = "Option::is_none")]
        language: Option<String>,
        pid: u32,
        version: u32,
    },
    /// The app in front, and the tab or document it shows, each time that changes.
    Focused {
        at_ms: u64,
        #[serde(flatten)]
        place: Place,
    },
    Pointed(Moment),
    Clicked {
        at_ms: u64,
        moment: String,
    },
    Left {
        at_ms: u64,
        moment: String,
    },
    Selected(Selection),
    /// The last selection is gone, and none took its place.
    Deselected {
        at_ms: u64,
    },
    /// Words are being heard. `Said` or `Quiet` closes it.
    Speaking {
        at_ms: u64,
    },
    /// What was being heard came to no words.
    Quiet {
        at_ms: u64,
    },
    Said(Utterance),
    /// What the window showed a while after a click in it.
    Resulted {
        at_ms: u64,
        moment: String,
        picture: String,
    },
    Pictured {
        #[serde(skip_serializing_if = "Vec::is_empty")]
        colors: Vec<String>,
        moment: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        screen: Option<String>,
        window: String,
        window_frame: Frame,
    },
    Ended {
        at_ms: u64,
    },
}

impl RecordingEvent {
    #[must_use]
    pub const fn started(
        at: Timestamp,
        continues: Option<String>,
        language: Option<String>,
        pid: u32,
    ) -> Self {
        Self::Started {
            at,
            continues,
            language,
            pid,
            version: VERSION,
        }
    }

    /// With its end, and its keys sorted.
    pub fn to_line(&self) -> serde_json::Result<String> {
        let mut fields = serde_json::to_value(self)?;
        // Sorted already, unless another crate of the app turns `preserve_order` on for everyone.
        fields.sort_all_objects();
        let mut line = fields.to_string();
        line.push('\n');
        Ok(line)
    }
}

fn to_the_millisecond<S: Serializer>(at: &Timestamp, serializer: S) -> Result<S::Ok, S::Error> {
    serializer.collect_str(&format_args!("{at:.3}"))
}
