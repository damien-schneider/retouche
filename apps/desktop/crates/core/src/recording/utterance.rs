use serde::{Deserialize, Serialize};

/// What was said in one breath, each word with the time it started.
#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Utterance {
    pub end_ms: u64,
    pub start_ms: u64,
    pub words: Vec<Word>,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Word {
    pub at_ms: u64,
    pub text: String,
}
