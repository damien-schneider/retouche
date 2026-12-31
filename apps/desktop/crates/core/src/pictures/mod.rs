mod colors;

use tokio::task::JoinHandle;

use crate::geometry::Rect;

pub use colors::main_colors;

/// People point just before they say it.
const POINTED_BEFORE_MS: u64 = 2000;
/// Words show up a while after they are said.
const HEARD_WITHIN_MS: u64 = 10_000;

/// What the screen showed at one moment, outline of the pointed element included, as JPEG files.
#[derive(Clone, Debug, PartialEq)]
pub struct ScreenPictures {
    pub window: Vec<u8>,
    /// What `window` shows of the screen.
    pub window_frame: Rect,
    /// The whole display. `None` when the window fills it: it would be the same picture twice.
    pub screen: Option<Vec<u8>>,
    /// The main ones of the pointed element, as `#rrggbb`.
    pub colors: Vec<String>,
}

/// Pictures that may still be on their way.
#[derive(Debug)]
pub enum ComingPictures {
    Pointed(JoinHandle<Option<ScreenPictures>>),
    /// The window a while after a click in it, as a JPEG file.
    AfterClick {
        at_ms: u64,
        window: JoinHandle<Option<Vec<u8>>>,
    },
}

#[derive(Debug)]
pub struct HeldPictures {
    pub moment: String,
    pub pictures: ComingPictures,
    left_ms: Option<u64>,
}

impl HeldPictures {
    fn was_pointed_after(&self, ms: u64) -> bool {
        self.left_ms.is_none_or(|left_ms| left_ms >= ms)
    }
}

/// Holds the pictures of each moment until something is said about it. The others never reach the
/// disk.
#[derive(Debug, Default)]
pub struct PictureShelf {
    held: Vec<HeldPictures>,
}

impl PictureShelf {
    pub fn hold(&mut self, pictures: ComingPictures, moment: String) {
        self.held.push(HeldPictures {
            moment,
            pictures,
            left_ms: None,
        });
    }

    /// The last click tells what several in a row led to.
    pub fn hold_after_click(
        &mut self,
        window: JoinHandle<Option<Vec<u8>>>,
        moment: String,
        at_ms: u64,
    ) {
        self.held.retain(|held| match &held.pictures {
            ComingPictures::AfterClick { window, .. } if held.moment == moment => {
                window.abort();
                false
            }
            _ => true,
        });
        self.hold(ComingPictures::AfterClick { at_ms, window }, moment);
    }

    pub fn left(&mut self, moment: &str, at_ms: u64) {
        for held in self.held.iter_mut().filter(|held| held.moment == moment) {
            held.left_ms = Some(at_ms);
        }
    }

    /// Takes the pictures of what was pointed at around an utterance that starts at `start_ms`.
    pub fn take_said_from(&mut self, start_ms: u64) -> impl Iterator<Item = HeldPictures> + use<> {
        let since_ms = start_ms.saturating_sub(POINTED_BEFORE_MS);
        std::mem::take(&mut self.held)
            .into_iter()
            .filter(move |held| held.was_pointed_after(since_ms))
    }

    /// Takes the pictures of one moment, when what was said is known to be about it.
    pub fn take_of(&mut self, moment: &str) -> impl Iterator<Item = HeldPictures> + use<> {
        let (taken, kept) = std::mem::take(&mut self.held)
            .into_iter()
            .partition::<Vec<_>, _>(|held| held.moment == moment);
        self.held = kept;
        taken.into_iter()
    }

    /// Call it while nobody talks: a sentence under way can still be about an old one.
    pub fn drop_old(&mut self, at_ms: u64) {
        let since_ms = at_ms.saturating_sub(HEARD_WITHIN_MS);
        self.held.retain(|held| held.was_pointed_after(since_ms));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn shelf_of(moments: &[(&str, Option<u64>)]) -> PictureShelf {
        let mut shelf = PictureShelf::default();
        for (moment, left_ms) in moments {
            let pictures = ComingPictures::Pointed(tokio::spawn(async { None }));
            shelf.hold(pictures, (*moment).to_owned());
            if let Some(left_ms) = left_ms {
                shelf.left(moment, *left_ms);
            }
        }
        shelf
    }

    fn taken_from(shelf: &mut PictureShelf, start_ms: u64) -> Vec<String> {
        let taken = shelf.take_said_from(start_ms);
        taken.map(|held| held.moment).collect()
    }

    #[tokio::test]
    async fn keeps_those_of_what_was_pointed_at_around_the_words_and_only_once() {
        let mut shelf = shelf_of(&[
            ("long before", Some(1000)),
            ("just before", Some(3500)),
            ("now", None),
        ]);

        assert_eq!(taken_from(&mut shelf, 5000), ["just before", "now"]);
        assert_eq!(taken_from(&mut shelf, 5000), [""; 0]);
    }

    #[tokio::test]
    async fn keeps_none_of_what_nobody_said_a_word_about() {
        let mut shelf = shelf_of(&[("old", Some(1000)), ("recent", Some(9000))]);
        shelf.drop_old(12_000);

        assert_eq!(taken_from(&mut shelf, 0), ["recent"]);
    }
}
