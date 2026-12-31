use serde::{Deserialize, Serialize};

/// Where on screen something happens: an app, the window it shows, and the page or document in it.
#[derive(Clone, Debug, Default, Deserialize, Eq, PartialEq, Serialize)]
pub struct Place {
    pub app: PointedApp,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub page: Option<PointedPage>,
    /// The project open in the app. Several when nothing tells which, none when the app or the page
    /// has its own `folder`.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub projects: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub window: Option<String>,
}

#[derive(Clone, Debug, Default, Deserialize, Eq, PartialEq, Serialize)]
pub struct PointedApp {
    /// The project it was built from, when it tells.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub folder: Option<String>,
    pub name: String,
    /// Where the app runs from. One built from source runs from its own project.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub path: Option<String>,
    /// Never written: it means nothing once the app has quit.
    #[serde(skip)]
    pub pid: Option<u32>,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
pub struct PointedPage {
    /// The folder its development server runs in, when this computer serves it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub folder: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    pub url: String,
}
