//! The pictures of a recording and the icons of apps, for the `<img>` of a page.

use std::io::Cursor;
use std::path::Path;

use image::ImageFormat;
use percent_encoding::percent_decode_str;
use tauri::http::{Request, Response, StatusCode, header};
use tauri::{AppHandle, Manager, UriSchemeContext, UriSchemeResponder, Wry};
use tokio::sync::Semaphore;

use crate::platform;
use crate::retouche::Retouche;

pub(crate) const APP_ICON: &str = "app-icon";
pub(crate) const PICTURE: &str = "picture";

/// A picture of the screen takes some 25 MB while it is scaled down.
static SCALING: Semaphore = Semaphore::const_new(4);

type Answer = Result<(Vec<u8>, ImageFormat), StatusCode>;

#[expect(clippy::needless_pass_by_value, reason = "Tauri gives it away")]
/// `/<recording>/<name>`, whole, or `?pixels=` wide at most.
pub(crate) fn answer_picture(
    context: UriSchemeContext<'_, Wry>,
    request: Request<Vec<u8>>,
    responder: UriSchemeResponder,
) {
    let app = context.app_handle().clone();
    tauri::async_runtime::spawn(async move {
        let _turn = SCALING.acquire().await;
        let read = tauri::async_runtime::spawn_blocking(move || picture(&app, &request)).await;
        responder.respond(response(
            read.unwrap_or(Err(StatusCode::INTERNAL_SERVER_ERROR)),
        ));
    });
}

/// `/<path of the app>`
pub(crate) fn answer_app_icon(
    _: UriSchemeContext<'_, Wry>,
    request: Request<Vec<u8>>,
    responder: UriSchemeResponder,
) {
    tauri::async_runtime::spawn_blocking(move || {
        let icon = path_of(&request)
            .and_then(|path| platform::app_icon(Path::new(&path)))
            .map(|icon| (icon, ImageFormat::Png));
        responder.respond(response(icon.ok_or(StatusCode::NOT_FOUND)));
    });
}

fn picture(app: &AppHandle, request: &Request<Vec<u8>>) -> Answer {
    let path = path_of(request).ok_or(StatusCode::BAD_REQUEST)?;
    let (recording, name) = path.split_once('/').ok_or(StatusCode::BAD_REQUEST)?;
    let file = app
        .state::<Retouche>()
        .recordings
        .picture(recording, name)
        .ok_or(StatusCode::BAD_REQUEST)?;
    let bytes = std::fs::read(file).map_err(|_| StatusCode::NOT_FOUND)?;
    let pixels = request.uri().query().and_then(pixels);
    match pixels {
        Some(pixels) => scaled_down(&bytes, pixels).map_err(|error| {
            tracing::error!(%error, name, "a picture can't be read");
            StatusCode::UNPROCESSABLE_ENTITY
        }),
        None => Ok((bytes, ImageFormat::Jpeg)),
    }
}

/// Whole, a long recording's pictures would take gigabytes.
fn scaled_down(bytes: &[u8], pixels: u32) -> image::ImageResult<(Vec<u8>, ImageFormat)> {
    let picture = image::load_from_memory_with_format(bytes, ImageFormat::Jpeg)?;
    let mut scaled = Vec::new();
    picture
        .thumbnail(pixels, pixels)
        .write_to(&mut Cursor::new(&mut scaled), ImageFormat::Jpeg)?;
    Ok((scaled, ImageFormat::Jpeg))
}

fn path_of(request: &Request<Vec<u8>>) -> Option<String> {
    let path = request.uri().path().strip_prefix('/')?;
    let path = percent_decode_str(path).decode_utf8().ok()?;
    Some(path.into_owned())
}

fn pixels(query: &str) -> Option<u32> {
    query.strip_prefix("pixels=")?.parse().ok()
}

fn response(answer: Answer) -> Response<Vec<u8>> {
    let mut response = match answer {
        Ok((bytes, format)) => {
            let mut response = Response::new(bytes);
            let headers = response.headers_mut();
            headers.insert(
                header::CONTENT_TYPE,
                header::HeaderValue::from_static(format.to_mime_type()),
            );
            // A picture never changes once it is written.
            headers.insert(
                header::CACHE_CONTROL,
                header::HeaderValue::from_static("max-age=31536000, immutable"),
            );
            response
        }
        Err(status) => {
            let mut response = Response::new(Vec::new());
            *response.status_mut() = status;
            response
        }
    };
    // The page asks from an address of its own.
    response.headers_mut().insert(
        header::ACCESS_CONTROL_ALLOW_ORIGIN,
        header::HeaderValue::from_static("*"),
    );
    response
}
