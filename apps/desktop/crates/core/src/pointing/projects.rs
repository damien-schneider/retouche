use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::time::Duration;

use tokio::time::Instant;
use url::Url;

use super::dev_servers::{DevServers, is_project_folder};
use crate::recording::{Place, PointedPage};

const KNOWN_FOR: Duration = Duration::from_secs(10);
/// More than that is no hint, only the names of everything someone works on.
const MAX_GUESSES: usize = 3;

/// Finds which project a place belongs to, in whatever app.
#[derive(Debug, Default)]
pub struct Projects {
    servers: DevServers,
    running: HashMap<u32, Known>,
}

#[derive(Debug)]
struct Known {
    folders: Vec<PathBuf>,
    since: Instant,
}

impl Projects {
    /// Writes in `place` the project it belongs to, or the few it can be. `code` is a file known to
    /// be in it.
    pub async fn add_to(&mut self, place: &mut Place, code: Option<&str>) {
        if let Some(page) = &mut place.page {
            page.folder = self.servers.folder(page).await;
        }
        let is_known = place.app.folder.is_some()
            || place
                .page
                .as_ref()
                .is_some_and(|page| page.folder.is_some());
        if !is_known {
            place.projects = self.shown_in(place, code).await;
        }
    }

    async fn shown_in(&mut self, place: &Place, code: Option<&str>) -> Vec<String> {
        let document = place.page.as_ref().and_then(file_shown);
        let files = [code, document.as_deref(), place.app.path.as_deref()];
        if let Some(project) = files.into_iter().flatten().find_map(project_around) {
            return vec![written(&project)];
        }
        let Some(pid) = place.app.pid else {
            return Vec::new();
        };
        let title = place.window.as_deref().unwrap_or_default();
        meant_by(title, self.folders_under(pid).await)
    }

    /// The shells of an editor or of a terminal run in the projects open in it.
    async fn folders_under(&mut self, pid: u32) -> &[PathBuf] {
        let is_fresh = |known: &Known| known.since.elapsed() < KNOWN_FOR;
        if !self.running.get(&pid).is_some_and(is_fresh) {
            let known = Known {
                folders: folders_of_family(pid).await,
                since: Instant::now(),
            };
            self.running.insert(pid, known);
        }
        self.running
            .get(&pid)
            .map_or(&[], |known| known.folders.as_slice())
    }
}

fn file_shown(page: &PointedPage) -> Option<String> {
    let file = Url::parse(&page.url).ok()?.to_file_path().ok()?;
    Some(written(&file))
}

fn written(path: &Path) -> String {
    path.to_string_lossy().into_owned()
}

/// The repository `file` is in.
fn project_around(file: impl AsRef<Path>) -> Option<PathBuf> {
    let home = std::env::home_dir()?;
    file.as_ref()
        .ancestors()
        .find(|folder| folder.join(".git").exists())
        .filter(|project| is_project_folder(project, &home))
        .map(Path::to_path_buf)
}

/// The projects around `folders` that the title of the window names. When it names none, all of
/// them, as long as they are few.
fn meant_by(title: &str, folders: &[PathBuf]) -> Vec<String> {
    let mut named = Vec::new();
    let mut all = Vec::new();
    for folder in folders {
        let Some(project) = project_around(folder) else {
            continue;
        };
        let is_named = [project.as_path(), folder]
            .into_iter()
            .filter_map(Path::file_name)
            .any(|name| names(title, &name.to_string_lossy()));
        let project = written(&project);
        if is_named && !named.contains(&project) {
            named.push(project.clone());
        }
        if !all.contains(&project) {
            all.push(project);
        }
    }
    let mut meant = if named.is_empty() { all } else { named };
    if meant.len() > MAX_GUESSES {
        meant.clear();
    }
    meant.sort();
    meant
}

/// `shop` is in "shop - cart.ts", and not in "workshop" nor in "shop.ts".
fn names(title: &str, name: &str) -> bool {
    let is_part = |letter: char| letter.is_alphanumeric() || "-_.".contains(letter);
    title.match_indices(name).any(|(at, found)| {
        let before = title.get(..at).and_then(|start| start.chars().next_back());
        let after = title
            .get(at + found.len()..)
            .and_then(|end| end.chars().next());
        !before.is_some_and(is_part) && !after.is_some_and(is_part)
    })
}

/// Where a process and all it started run.
#[cfg(unix)]
async fn folders_of_family(pid: u32) -> Vec<PathBuf> {
    let running = printed("ps", &["-Ao", "pid=,ppid="]).await;
    let family = family_of(pid, &running)
        .iter()
        .map(ToString::to_string)
        .collect::<Vec<_>>()
        .join(",");
    let open = printed("lsof", &["-a", "-d", "cwd", "-Fn", "-p", &family]).await;
    let mut folders: Vec<_> = open
        .lines()
        .filter_map(|line| line.strip_prefix('n').map(PathBuf::from))
        .collect();
    folders.sort();
    folders.dedup();
    folders
}

/// Windows tells the folder of another process to nobody but a debugger.
#[cfg(not(unix))]
fn folders_of_family(_pid: u32) -> std::future::Ready<Vec<PathBuf>> {
    std::future::ready(Vec::new())
}

/// `running` has the number of a process and that of its parent on each line.
#[cfg(unix)]
fn family_of(pid: u32, running: &str) -> Vec<u32> {
    let mut children: HashMap<u32, Vec<u32>> = HashMap::new();
    for line in running.lines() {
        let mut numbers = line.split_whitespace().map(str::parse);
        if let (Some(Ok(child)), Some(Ok(parent))) = (numbers.next(), numbers.next()) {
            children.entry(parent).or_default().push(child);
        }
    }
    let mut family = Vec::new();
    let mut to_follow = vec![pid];
    while let Some(next) = to_follow.pop() {
        family.push(next);
        // Taken out: followed twice, a list that loops would never end.
        to_follow.extend(children.remove(&next).unwrap_or_default());
    }
    family
}

#[cfg(unix)]
async fn printed(program: &str, arguments: &[&str]) -> String {
    tokio::process::Command::new(program)
        .args(arguments)
        .output()
        .await
        .inspect_err(|error| tracing::warn!(%error, program, "can't be run"))
        .map(|output| String::from_utf8_lossy(&output.stdout).into_owned())
        .unwrap_or_default()
}

#[cfg(test)]
#[cfg(unix)]
mod tests {
    use super::*;
    use crate::recording::PointedApp;

    /// This test runs in the repository of Retouche, as a shell of an editor would.
    fn here() -> PathBuf {
        std::env::current_dir().unwrap()
    }

    fn repository() -> String {
        let above = |folder: &&Path| folder.join(".git").exists();
        written(here().ancestors().find(above).unwrap())
    }

    fn editor(pid: Option<u32>, window: &str) -> Place {
        Place {
            app: PointedApp {
                name: "Zed".into(),
                path: Some("/Applications/Zed.app".into()),
                pid,
                ..PointedApp::default()
            },
            window: Some(window.into()),
            ..Place::default()
        }
    }

    async fn projects_of(mut place: Place, code: Option<&str>) -> Vec<String> {
        Projects::default().add_to(&mut place, code).await;
        place.projects
    }

    #[tokio::test]
    async fn an_editor_or_a_terminal_is_in_the_project_its_shells_run_in() {
        let place = editor(Some(std::process::id()), "zsh");
        assert_eq!(projects_of(place, None).await, [repository()]);
    }

    #[tokio::test]
    async fn selected_code_is_in_the_project_of_its_file_whatever_runs_in_the_editor() {
        let file = written(&here().join("src/lib.rs"));
        let place = editor(None, "");
        assert_eq!(projects_of(place, Some(&file)).await, [repository()]);
    }

    #[tokio::test]
    async fn an_open_document_is_in_the_project_around_it() {
        let mut place = editor(None, "lib.rs");
        let file = here().join("src/lib.rs");
        place.page = Some(PointedPage {
            folder: None,
            title: None,
            url: Url::from_file_path(file).unwrap().into(),
        });
        assert_eq!(projects_of(place, None).await, [repository()]);
    }

    #[tokio::test]
    async fn an_app_that_runs_nothing_and_shows_no_file_is_in_no_project() {
        assert_eq!(projects_of(editor(None, "Inbox"), None).await, [""; 0]);
    }

    /// Repositories of a person, in their folder: elsewhere they are none of theirs.
    fn repositories(names: &[&str]) -> (tempfile::TempDir, Vec<PathBuf>) {
        let home = tempfile::tempdir_in(here().join("../../target")).unwrap();
        let folders = names.iter().map(|name| {
            let folder = home.path().join(name);
            std::fs::create_dir_all(folder.join(".git")).unwrap();
            folder
        });
        let folders = folders.collect();
        (home, folders)
    }

    fn last_names(projects: &[String]) -> Vec<&str> {
        projects
            .iter()
            .filter_map(|project| Path::new(project).file_name()?.to_str())
            .collect()
    }

    #[test]
    fn the_title_of_the_window_tells_which_of_many_projects_is_meant() {
        let (_home, folders) = repositories(&["blog", "shop", "shop-api", "site", "tools"]);
        for (title, meant) in [
            ("shop", vec!["shop"]),
            ("cart.ts — shop", vec!["shop"]),
            ("~/code/shop-api", vec!["shop-api"]),
            ("shop | blog", vec!["blog", "shop"]),
            ("workshop", vec![]),
            ("shop.ts", vec![]),
            ("zsh", vec![]),
        ] {
            assert_eq!(last_names(&meant_by(title, &folders)), meant, "{title}");
        }
    }

    #[test]
    fn a_few_projects_are_all_told_when_nothing_says_which() {
        let (_home, folders) = repositories(&["shop", "blog"]);
        assert_eq!(last_names(&meant_by("zsh", &folders)), ["blog", "shop"]);
    }

    #[test]
    fn a_family_is_a_process_and_all_it_started_even_when_the_list_loops() {
        let running = " 1 0\n 10 1\n 11 10\n 12 11\n 20 1\n 10 12\n";
        let mut family = family_of(10, running);
        family.sort_unstable();
        family.dedup();
        assert_eq!(family, [10, 11, 12]);
    }
}
