use std::fmt;
use std::sync::Arc;
use std::time::Duration;

use tokio::sync::{Mutex, mpsc};
use tokio::task::{JoinHandle, spawn_blocking};
use tokio::time::sleep;

use crate::geometry::Rect;
use crate::pictures::ComingPictures;
use crate::pointing::Sighting;
use crate::recording::{Place, RecordingClock};
use crate::selecting::{CopiedText, MouseRelease, SelectedText};
use crate::senses::{InFront, MicrophoneMissing, OpenSenses, Senses};

const LOOK_EVERY: Duration = Duration::from_millis(50);
const LOOK_AT_FOCUS_EVERY: Duration = Duration::from_millis(500);
/// What a click leads to has mostly come by then, an animation and a quick server included.
const CLICK_SHOWS_AFTER: Duration = Duration::from_millis(800);

/// Asks the senses away from the threads that must stay free. One that crashes only leaves its
/// answer out.
#[derive(Clone)]
pub(super) struct Asker {
    senses: Arc<dyn Senses>,
    /// Held during a look under the pointer: the first look of a recording waits for the last one
    /// of the recording before it.
    looking: Arc<Mutex<()>>,
}

/// What a sense answered to a question asked at `at_ms`.
#[derive(Debug)]
pub(super) struct Look<T> {
    pub(super) at_ms: u64,
    pub(super) seen: T,
}

/// What a copy found, in an app that hides what is selected in it.
#[derive(Debug)]
pub(super) struct Copy {
    pub(super) place: Place,
    pub(super) copied: Option<CopiedText>,
}

/// The app in front, and what the person copied there since the last look.
#[derive(Debug)]
pub(super) struct Focus {
    pub(super) front: InFront,
    pub(super) new_copy: Option<CopiedText>,
}

impl fmt::Debug for Asker {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.debug_struct("Asker").finish_non_exhaustive()
    }
}

impl Asker {
    pub(super) fn new(senses: Arc<dyn Senses>) -> Self {
        Self {
            senses,
            looking: Arc::default(),
        }
    }

    /// The clock starts with the audio: the words are timed on it.
    pub(super) async fn open(&self) -> Result<(OpenSenses, RecordingClock), MicrophoneMissing> {
        self.ask(|senses| senses.open().map(|open| (open, RecordingClock::start())))
            .await
            .unwrap_or(Err(MicrophoneMissing))
    }

    /// The answer can be waited for later, or never.
    pub(super) fn pictures(&self, window: Rect, element: Option<Rect>) -> ComingPictures {
        let senses = Arc::clone(&self.senses);
        ComingPictures::Pointed(spawn_blocking(move || senses.pictures(window, element)))
    }

    /// Call it at the click.
    pub(super) fn picture_after_click(&self, window: Rect) -> JoinHandle<Option<Vec<u8>>> {
        let asker = self.clone();
        tokio::spawn(async move {
            sleep(CLICK_SHOWS_AFTER).await;
            let picture = asker.ask(move |senses| senses.window_picture(window));
            picture.await.flatten()
        })
    }

    /// Ends once its receiver is dropped.
    pub(super) fn watch_pointer(
        &self,
        clock: RecordingClock,
    ) -> mpsc::Receiver<Look<Option<Sighting>>> {
        let asker = self.clone();
        watch(LOOK_EVERY, clock, move || {
            let asker = asker.clone();
            async move { asker.under_pointer().await }
        })
    }

    /// Ends once its receiver is dropped.
    pub(super) fn watch_focus(&self, clock: RecordingClock) -> mpsc::Receiver<Look<Option<Focus>>> {
        let asker = self.clone();
        watch(LOOK_AT_FOCUS_EVERY, clock, move || {
            let asker = asker.clone();
            async move { asker.ask(focus).await.flatten() }
        })
    }

    /// Most apps tell what is selected at each look at the focus. The others are asked once the
    /// mouse has let go. Ends once `releases` has, with every copy told.
    pub(super) fn watch_selecting(
        &self,
        mut releases: mpsc::UnboundedReceiver<MouseRelease>,
        clock: RecordingClock,
    ) -> mpsc::UnboundedReceiver<Look<Copy>> {
        let (copy, copies) = mpsc::unbounded_channel();
        let asker = self.clone();
        tokio::spawn(async move {
            while let Some(release) = releases.recv().await {
                let at_ms = clock.now_ms();
                if let Some(seen) = asker.copy_after(release).await {
                    let _ = copy.send(Look { at_ms, seen });
                }
            }
        });
        copies
    }

    /// `None` when the app in front tells by itself what is selected.
    async fn copy_after(&self, release: MouseRelease) -> Option<Copy> {
        let front = self.in_front().await?;
        if front.selected != SelectedText::Hidden {
            return None;
        }
        let copied = if release.can_have_selected() {
            self.ask(Senses::copied).await.flatten()
        } else {
            None
        };
        Some(Copy {
            place: front.place,
            copied,
        })
    }

    async fn in_front(&self) -> Option<InFront> {
        self.ask(Senses::in_front).await.flatten()
    }

    async fn under_pointer(&self) -> Option<Sighting> {
        let looking = Arc::clone(&self.looking).lock_owned().await;
        let look = self.ask(move |senses| {
            let _looking = looking;
            senses.under_pointer()
        });
        look.await.flatten()
    }

    async fn ask<T: Send + 'static>(
        &self,
        question: impl FnOnce(&dyn Senses) -> T + Send + 'static,
    ) -> Option<T> {
        let senses = Arc::clone(&self.senses);
        run_blocking(move || question(&*senses)).await
    }
}

/// The clipboard is read only in an app that hides its selection. The others told it already, and
/// what they copy besides, as a password from the button beside it, was never selected.
fn focus(senses: &dyn Senses) -> Option<Focus> {
    // Asked first: what is copied during the look is for the next one.
    let has_new_copy = senses.has_new_copy();
    let front = senses.in_front()?;
    let new_copy = if has_new_copy && front.selected == SelectedText::Hidden {
        senses.clipboard()
    } else {
        None
    };
    Some(Focus { front, new_copy })
}

/// `None` when it crashed.
pub(super) async fn run_blocking<T: Send + 'static>(
    work: impl FnOnce() -> T + Send + 'static,
) -> Option<T> {
    spawn_blocking(work)
        .await
        .inspect_err(|crash| tracing::error!(%crash, "a sense crashed"))
        .ok()
}

fn watch<T: Send + 'static, Asking: Future<Output = T> + Send>(
    every: Duration,
    clock: RecordingClock,
    ask: impl Fn() -> Asking + Send + 'static,
) -> mpsc::Receiver<Look<T>> {
    let (look, looks) = mpsc::channel(1);
    tokio::spawn(async move {
        loop {
            let at_ms = clock.now_ms();
            let seen = ask().await;
            if look.send(Look { at_ms, seen }).await.is_err() {
                return;
            }
            tokio::select! {
                () = look.closed() => return,
                () = sleep(every) => {}
            }
        }
    });
    looks
}
