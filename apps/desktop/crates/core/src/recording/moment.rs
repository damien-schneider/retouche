use serde::{Deserialize, Serialize};

use super::Place;
use crate::geometry::{Frame, Point};

/// One visit of the pointer to an element, long enough to mean it.
#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Moment {
    pub id: String,
    pub at_ms: u64,
    pub pointer: Point,
    #[serde(flatten)]
    pub place: Place,
    pub element: PointedElement,
    /// The elements around it, nearest first.
    pub inside: Vec<SurroundingElement>,
}

#[derive(Clone, Debug, Default, Deserialize, Eq, PartialEq, Serialize)]
pub struct PointedElement {
    /// What a link leads to, where an image comes from, or the path of a file.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub address: Option<String>,
    pub classes: Vec<String>,
    pub frame: Frame,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub id: Option<String>,
    pub label: String,
    pub role: String,
    /// "disabled", "on", "expanded"… Empty when there is nothing to say.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub states: Vec<String>,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
pub struct SurroundingElement {
    pub classes: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub label: Option<String>,
    pub role: String,
}
