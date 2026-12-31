use std::ptr::NonNull;

use objc2::MainThreadMarker;
use objc2::rc::Retained;
use objc2_app_kit::{NSEvent, NSView, NSWindow};
use objc2_foundation::{NSPoint, NSSize};
use retouche_core::geometry::Rect;
use retouche_core::pointing::Outline;

use super::bar::Bar;
use super::captions::Captions;
use super::guide::Guide;
use super::outline::OutlineFrame;
use super::parts::cursor::set_cursor_from_behind;
use super::toolbar::TranscriptAction;
use super::transcript::Transcript;
use crate::permission::Permission;

/// A window Tauri made, and the web view in it.
#[derive(Clone, Debug)]
pub struct HostedPage {
    pub(super) window: Retained<NSWindow>,
    pub(super) web_view: Retained<NSView>,
}

impl HostedPage {
    /// `None` when Tauri gave no window, or no web view.
    ///
    /// # Safety
    /// `window` is an `NSWindow` and `web_view` an `NSView`, both alive.
    #[must_use]
    pub unsafe fn new(
        window: *mut std::ffi::c_void,
        web_view: *mut std::ffi::c_void,
        _: MainThreadMarker,
    ) -> Option<Self> {
        let window = NonNull::new(window.cast::<NSWindow>())?;
        let web_view = NonNull::new(web_view.cast::<NSView>())?;
        // SAFETY: As promised by whoever calls.
        unsafe {
            Some(Self {
                window: Retained::retain(window.as_ptr())?,
                web_view: Retained::retain(web_view.as_ptr())?,
            })
        }
    }
}

/// Where the person left things, for next time. In points, up from the bottom of the main display.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Appearance {
    /// The middle of its bottom edge.
    pub bar_foot: Option<(f64, f64)>,
    pub transcript_size: Option<(f64, f64)>,
}

/// Everything Retouche draws. The outline and the captions let each click through, the bar and the
/// transcript take their own.
#[derive(Debug)]
pub struct Surfaces {
    bar: Bar,
    captions: Captions,
    guide: Option<Guide>,
    outline: OutlineFrame,
    transcript: Transcript,
}

impl Surfaces {
    #[must_use]
    pub fn new(pages: &Pages, before: Appearance, mtm: MainThreadMarker) -> Self {
        let foot = before.bar_foot.map(|(x, y)| NSPoint::new(x, y));
        set_cursor_from_behind();
        Self {
            bar: Bar::new(&pages.bar, foot, mtm),
            captions: Captions::new(&pages.captions),
            guide: Guide::new(mtm),
            outline: OutlineFrame::new(mtm),
            transcript: Transcript::new(
                &pages.transcript,
                before
                    .transcript_size
                    .map(|(width, height)| NSSize::new(width, height)),
                mtm,
            ),
        }
    }

    #[must_use]
    pub fn appearance(&self) -> Appearance {
        let size = self.transcript.size();
        let foot = self.foot_alone();
        Appearance {
            bar_foot: Some((foot.x, foot.y)),
            transcript_size: Some((size.width, size.height)),
        }
    }

    /// Of the bar. In an open transcript, it may be away from where the person left it.
    fn foot_alone(&self) -> NSPoint {
        self.transcript
            .way_back()
            .unwrap_or_else(|| self.bar.foot())
    }

    pub fn fit_bar(&self, width: f64, height: f64, mtm: MainThreadMarker) {
        self.bar.fit(NSSize::new(width, height), mtm);
    }

    /// Above the bar, counted down from the top of its page. `None` once there is nothing to tell.
    pub fn fit_card(&self, card: Option<Rect>) {
        self.bar.fit_card(card);
    }

    pub fn let_bar_take_keyboard(&self, takes: bool) {
        self.bar.take_keyboard(takes);
    }

    pub fn let_conversation_start(&self, can: bool) {
        self.transcript.let_conversation_start(can);
    }

    pub fn open_transcript(&self, mtm: MainThreadMarker) {
        self.bar.come_back(mtm);
        self.transcript.open(&self.bar, mtm);
        self.captions.make_room(self.transcript.frame(), mtm);
    }

    pub fn show_bar_alone(&self, mtm: MainThreadMarker) {
        self.bar.come_back(mtm);
        self.transcript.close(&self.bar);
        self.captions.make_room(None, mtm);
    }

    /// Nothing is left on the screen. What records goes on.
    pub fn put_away(&self, mtm: MainThreadMarker) {
        let foot = self.foot_alone();
        self.transcript.leave(&self.bar);
        self.bar.put_away(foot);
        self.captions.make_room(None, mtm);
    }

    /// Its buttons only show once there is someone to tell.
    pub fn on_transcript_action(
        &self,
        then: impl Fn(TranscriptAction) + 'static,
        mtm: MainThreadMarker,
    ) {
        self.transcript.on_action(then, mtm);
    }

    pub fn on_transcript_resized(&self, then: impl Fn() + 'static) {
        self.transcript.on_resized(then);
    }

    /// By its button or its shortcut. It is up to whoever is told to close it.
    pub fn on_transcript_minimized(&self, then: impl Fn() + 'static) {
        self.transcript.on_minimized(then);
    }

    pub fn transcript_resized(&self, mtm: MainThreadMarker) {
        self.transcript.lay_out(&self.bar);
        self.captions.make_room(self.transcript.frame(), mtm);
    }

    /// As the page now draws the list of recordings.
    pub fn fit_list(&self, width: f64) {
        self.transcript.set_list_width(width, &self.bar);
    }

    pub fn bar_moved(&self) {
        if !self.transcript.is_open() {
            self.forget_way_back_if_dragged();
        }
    }

    pub fn transcript_moved(&self) {
        if self.transcript.is_open() && !self.transcript.is_resized() {
            self.forget_way_back_if_dragged();
        }
    }

    /// Dragged by the person, closing leaves the bar where it now is.
    fn forget_way_back_if_dragged(&self) {
        if NSEvent::pressedMouseButtons() != 0 {
            self.transcript.forget_way_back();
        }
    }

    pub fn screens_changed(&self, mtm: MainThreadMarker) {
        self.bar.bring_back_in_view(mtm);
        self.transcript.fit_on_screen(&self.bar, mtm);
    }

    pub fn show_outline(&self, outline: Option<Outline>, mtm: MainThreadMarker) {
        self.outline.show(outline, mtm);
    }

    /// Beside the list of System Settings that Retouche must be in, for the person to drag it there.
    pub fn guide_to(&self, permission: Permission) {
        let Some(guide) = &self.guide else { return };
        if permission.is_given_by_drop() {
            guide.lead_to(permission);
        } else {
            guide.leave();
        }
    }

    pub fn show_captions(&self, has_words: bool, mtm: MainThreadMarker) {
        self.captions.show(has_words, self.transcript.frame(), mtm);
    }
}

/// The three pages Tauri hosts.
#[derive(Clone, Debug)]
pub struct Pages {
    pub bar: HostedPage,
    pub captions: HostedPage,
    pub transcript: HostedPage,
}
