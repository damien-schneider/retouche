use std::sync::Arc;

use tokio::sync::mpsc::UnboundedSender;

use super::asker::{Asker, Copy, Focus, Look};
use super::board::Board;
use super::writing::Note;
use crate::geometry::Rect;
use crate::pictures::PictureShelf;
use crate::pointing::{PointerTrail, Sighting};
use crate::recording::{Place, RecordingClock, RecordingEvent};
use crate::selecting::SelectionTrail;
use crate::senses::InFront;
use crate::speech::Heard;

/// Forgotten, it would go on hearing the room.
const STOPS_AFTER_SILENCE_MS: u64 = 30 * 60 * 1000;
/// Long enough to read them, short enough to give the screen back.
const CAPTIONS_STAY_MS: u64 = 4000;

/// People also say it first, then show it: "when I click here, it breaks".
const CLICK_BELONGS_TO_WORDS_MS: u64 = 5000;

/// One recording under way: turns what is seen and heard into what its file keeps of it.
pub(super) struct ActiveRecording {
    asker: Asker,
    board: Arc<Board>,
    clock: RecordingClock,
    notes: UnboundedSender<Note>,
    shelf: PictureShelf,
    trail: PointerTrail,
    selections: SelectionTrail,
    focused: Option<Place>,
    under_pointer: Option<Framed>,
    is_speaking: bool,
    last_heard_ms: u64,
    last_said_ms: Option<u64>,
}

/// Where the window under the pointer is on screen, and the element in it.
#[derive(Clone, Copy)]
struct Framed {
    window: Rect,
    element: Option<Rect>,
}

impl ActiveRecording {
    pub(super) fn begin(
        asker: Asker,
        board: Arc<Board>,
        clock: RecordingClock,
        notes: UnboundedSender<Note>,
    ) -> Self {
        Self {
            asker,
            board,
            clock,
            notes,
            shelf: PictureShelf::default(),
            trail: PointerTrail::default(),
            selections: SelectionTrail::default(),
            focused: None,
            under_pointer: None,
            is_speaking: false,
            last_heard_ms: 0,
            last_said_ms: None,
        }
    }

    pub(super) fn hear(&mut self, heard: Heard) {
        self.last_heard_ms = self.clock.now_ms();
        self.board.show_heard(&heard);
        let was_speaking = self.is_speaking;
        self.is_speaking = matches!(heard, Heard::Speaking(_));
        let at_ms = self.last_heard_ms;
        match heard {
            Heard::Speaking(_) if was_speaking => {}
            Heard::Speaking(_) => self.note(RecordingEvent::Speaking { at_ms }),
            Heard::Quiet => self.note(RecordingEvent::Quiet { at_ms }),
            Heard::Said(utterance) => {
                self.last_said_ms = Some(utterance.end_ms);
                // Before the words: whoever reads them finds the pictures there.
                for held in self.shelf.take_said_from(utterance.start_ms) {
                    self.write(Note::Pictures(held));
                }
                self.note(RecordingEvent::Said(utterance));
            }
        }
    }

    pub(super) fn see_pointer(&mut self, look: Look<Option<Sighting>>) {
        let Look { at_ms, seen } = look;
        self.board
            .show_pointed(seen.as_ref().and_then(Sighting::outline));
        self.board
            .show_seconds(u32::try_from(at_ms / 1000).unwrap_or(u32::MAX));
        self.under_pointer = seen.as_ref().map(|seen| Framed {
            window: seen.window_frame,
            element: seen.outline().map(|outline| outline.frame),
        });
        let event = self.trail.saw(seen, at_ms);
        self.note_all(event);
        self.clear_old_captions();
        self.stop_if_left_alone();
    }

    pub(super) fn see_focus(&mut self, look: Look<Option<Focus>>) {
        let Look { at_ms, seen } = look;
        let Some(Focus { front, new_copy }) = seen else {
            return;
        };
        let InFront { place, selected } = front;
        if self.focused.as_ref() != Some(&place) {
            self.focused = Some(place.clone());
            self.note(RecordingEvent::Focused {
                at_ms,
                place: place.clone(),
            });
        }
        if let Some(copy) = new_copy {
            let event = self.selections.copied_by_hand(copy, place.clone(), at_ms);
            self.note_all(event);
        }
        let event = self.selections.saw(selected, place, at_ms);
        self.note_all(event);
    }

    pub(super) fn see_copy(&mut self, look: Look<Copy>) {
        let Copy { place, copied } = look.seen;
        let event = self.selections.copied(copied, place, look.at_ms);
        self.note_all(event);
    }

    pub(super) fn click(&mut self) {
        let at_ms = self.clock.now_ms();
        for event in self.trail.clicked(at_ms) {
            let clicked = match &event {
                RecordingEvent::Clicked { moment, .. } => Some(moment.clone()),
                _ => None,
            };
            self.note(event);
            if let Some(moment) = clicked {
                self.hold_picture_after_click(&moment, at_ms);
            }
        }
    }

    /// The file is whole once its writer has written what came before.
    pub(super) fn end(mut self) {
        self.board.show_pointed(None);
        let at_ms = self.clock.now_ms();
        let left = self.trail.leave(at_ms);
        self.note_all(left);
        self.note(RecordingEvent::Ended { at_ms });
    }

    fn note_all(&mut self, events: impl IntoIterator<Item = RecordingEvent>) {
        for event in events {
            self.note(event);
        }
    }

    pub(super) fn note(&mut self, event: RecordingEvent) {
        match &event {
            RecordingEvent::Pointed(moment) => self.hold_pictures(moment.id.clone()),
            RecordingEvent::Left { at_ms, moment } => self.shelf.left(moment, *at_ms),
            _ => {}
        }
        self.write(Note::Event(event));
    }

    fn write(&self, note: Note) {
        // The writer is only gone once the disk refused a note, which ends the recording.
        let _ = self.notes.send(note);
    }

    fn hold_pictures(&mut self, moment: String) {
        let Some(Framed { window, element }) = self.under_pointer else {
            return;
        };
        if !self.is_speaking {
            self.shelf.drop_old(self.clock.now_ms());
        }
        let pictures = self.asker.pictures(window, element);
        self.shelf.hold(pictures, moment);
    }

    fn hold_picture_after_click(&mut self, moment: &str, at_ms: u64) {
        let Some(Framed { window, .. }) = self.under_pointer else {
            return;
        };
        let picture = self.asker.picture_after_click(window);
        self.shelf
            .hold_after_click(picture, moment.to_owned(), at_ms);
        if self.has_just_said_it(at_ms) {
            for held in self.shelf.take_of(moment) {
                self.write(Note::Pictures(held));
            }
        }
    }

    /// While someone talks, the words to come take what they are about.
    fn has_just_said_it(&self, at_ms: u64) -> bool {
        let is_recent = |said_ms| at_ms.saturating_sub(said_ms) <= CLICK_BELONGS_TO_WORDS_MS;
        !self.is_speaking && self.last_said_ms.is_some_and(is_recent)
    }

    fn clear_old_captions(&self) {
        if self.silent_for_ms() > CAPTIONS_STAY_MS {
            self.board.clear_captions();
        }
    }

    /// Asleep, the computer stops the clock the words are timed on.
    fn stop_if_left_alone(&self) {
        let is_forgotten = self.silent_for_ms() > STOPS_AFTER_SILENCE_MS;
        if is_forgotten || self.clock.has_slept() {
            self.board.request_stop();
        }
    }

    fn silent_for_ms(&self) -> u64 {
        self.clock.now_ms().saturating_sub(self.last_heard_ms)
    }
}
