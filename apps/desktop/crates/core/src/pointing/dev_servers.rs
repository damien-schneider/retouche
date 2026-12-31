use std::collections::HashMap;
use std::path::Path;
use std::time::Duration;

use tokio::time::Instant;
use url::Url;

use super::address::local_port;
use crate::recording::PointedPage;

const KNOWN_FOR: Duration = Duration::from_secs(10);

/// Finds which project a page on this computer comes from: the folder its development server runs
/// in.
#[derive(Debug, Default)]
pub(super) struct DevServers {
    known: HashMap<u16, Known>,
}

#[derive(Debug)]
struct Known {
    folder: Option<String>,
    since: Instant,
}

impl DevServers {
    /// `None` for a page this computer does not serve.
    pub(super) async fn folder(&mut self, page: &PointedPage) -> Option<String> {
        let port = local_port(&Url::parse(&page.url).ok()?)?;
        if let Some(known) = self.known.get(&port)
            && known.since.elapsed() < KNOWN_FOR
        {
            return known.folder.clone();
        }
        let folder = folder_listening_on(port).await.filter(|folder| {
            std::env::home_dir().is_some_and(|home| is_project_folder(folder, &home))
        });
        let known = Known {
            folder: folder.clone(),
            since: Instant::now(),
        };
        self.known.insert(port, known);
        folder
    }
}

/// A server started by the system, or in a container, runs in `/` or in the library.
pub(super) fn is_project_folder(folder: impl AsRef<Path>, home: &Path) -> bool {
    let folder = folder.as_ref();
    folder != home && folder.starts_with(home) && !folder.starts_with(home.join("Library"))
}

#[cfg(unix)]
async fn folder_listening_on(port: u16) -> Option<String> {
    let port = format!("-iTCP:{port}");
    let process = first_field('p', &["-nP", &port, "-sTCP:LISTEN", "-Fp"]).await?;
    first_field('n', &["-a", "-p", &process, "-d", "cwd", "-Fn"]).await
}

/// Windows has no `lsof`, and tells the folder of another process to nobody but a debugger: a page
/// comes without its project there.
#[cfg(not(unix))]
fn folder_listening_on(_port: u16) -> std::future::Ready<Option<String>> {
    std::future::ready(None)
}

/// `lsof` starts each line with the letter of the field it gives.
#[cfg(unix)]
async fn first_field(letter: char, arguments: &[&str]) -> Option<String> {
    let output = tokio::process::Command::new("lsof")
        .args(arguments)
        .output()
        .await
        .inspect_err(|error| tracing::warn!(%error, "lsof can't be run"))
        .ok()?;
    String::from_utf8_lossy(&output.stdout)
        .lines()
        .find_map(|line| line.strip_prefix(letter).map(str::to_owned))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_project_is_in_the_folder_of_the_person_and_not_in_their_library() {
        let home = Path::new("/Users/sam");
        assert!(is_project_folder("/Users/sam/code/shop", home));
        for folder in [
            "/",
            "/Users/sam",
            "/Users/samuel/code",
            "/Users/sam/Library/Caches",
        ] {
            assert!(!is_project_folder(folder, home), "{folder}");
        }
    }

    /// This test is the server: it runs in the folder of this crate.
    #[cfg(unix)]
    #[tokio::test]
    async fn a_page_served_here_comes_from_the_folder_its_server_runs_in() {
        let server = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = server.local_addr().unwrap().port();

        let folder = folder_listening_on(port).await.unwrap();

        assert_eq!(Path::new(&folder), std::env::current_dir().unwrap());
    }
}
