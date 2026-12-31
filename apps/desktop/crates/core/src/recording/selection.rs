use serde::{Deserialize, Serialize};

use super::Place;

/// Text someone selected, and where.
#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Selection {
    pub id: String,
    pub at_ms: u64,
    pub text: String,
    #[serde(flatten)]
    pub place: Place,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub code: Option<CodeLines>,
}

/// Where a text is in a project, when the editor tells.
#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CodeLines {
    pub file: String,
    /// Counted from 1, as editors show them.
    pub first_line: u32,
    pub last_line: u32,
}
