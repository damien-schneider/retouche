//! The card that floats beside System Settings, which the person drags into its list.
//!
//! macOS shows no list until an app is in it, and may never put it there itself.

mod card;
mod place;
mod settings;

use std::cell::{Cell, RefCell};
use std::ptr::NonNull;
use std::rc::{Rc, Weak};

use block2::RcBlock;
use objc2::MainThreadMarker;
use objc2::rc::Retained;
use objc2_app_kit::NSFloatingWindowLevel;
use objc2_foundation::NSTimer;
use retouche_core::geometry::Rect;

use super::parts::glass::glass_holding;
use super::parts::motion::{fade_in, fade_out};
use super::parts::panel::{ActivePanel, clear_panel};
use super::parts::placement::{ns_rect, sized, turned_over, visible_around};
use crate::permission::Permission;
use card::{CARD_SIZE, DragCard};
use place::beside_list;
use settings::{Settings, settings};

/// Often enough to follow the window of System Settings as it is dragged.
const SECONDS_BETWEEN_LOOKS: f64 = 1.0 / 30.0;

#[derive(Debug)]
pub(super) struct Guide(Rc<State>);

#[derive(Debug)]
struct State {
    window: Retained<ActivePanel>,
    card: Retained<DragCard>,
    is_shown: Cell<bool>,
    was_settings_open: Cell<bool>,
    looks: RefCell<Option<Retained<NSTimer>>>,
}

impl Guide {
    /// `None` when Retouche runs outside of an app, as it does in development: there is nothing to
    /// drag.
    pub(super) fn new(mtm: MainThreadMarker) -> Option<Self> {
        let app = card::own_app()?;
        let state = Rc::new_cyclic(|state: &Weak<State>| {
            let closed = state.clone();
            let card = DragCard::new(
                app,
                move || {
                    if let Some(state) = closed.upgrade() {
                        state.leave();
                    }
                },
                mtm,
            );
            let window = clear_panel(NSFloatingWindowLevel, mtm);
            window.setAlphaValue(0.0);
            window.setHasShadow(true);
            window.setContentView(Some(&glass_holding(&card, sized(CARD_SIZE), mtm)));
            State {
                window,
                card,
                is_shown: Cell::new(false),
                was_settings_open: Cell::new(false),
                looks: RefCell::new(None),
            }
        });
        Some(Self(state))
    }

    /// Stays beside System Settings until the permission is given, or the person closes it.
    pub(super) fn lead_to(&self, permission: Permission) {
        self.leave();
        let state = Rc::downgrade(&self.0);
        let look = RcBlock::new(move |_: NonNull<NSTimer>| {
            if let (Some(state), Some(mtm)) = (state.upgrade(), MainThreadMarker::new()) {
                state.follow(permission, mtm);
            }
        });
        // SAFETY: Scheduled from the main thread, it calls the block there, the only thread the
        // state is touched on.
        let looks = unsafe {
            NSTimer::scheduledTimerWithTimeInterval_repeats_block(
                SECONDS_BETWEEN_LOOKS,
                true,
                &look,
            )
        };
        self.0.looks.replace(Some(looks));
    }

    pub(super) fn leave(&self) {
        self.0.leave();
    }
}

impl State {
    fn follow(&self, permission: Permission, mtm: MainThreadMarker) {
        if self.card.is_held() {
            return;
        }
        if permission.is_granted() {
            self.leave();
            return;
        }
        match settings() {
            Settings::InFront(window) => {
                self.was_settings_open.set(true);
                self.show_beside(turned_over(window, mtm), mtm);
            }
            Settings::Behind => self.hide(),
            // Just asked for, it takes a moment to open.
            Settings::Closed if self.was_settings_open.get() => self.leave(),
            Settings::Closed => {}
        }
    }

    fn show_beside(&self, settings: Rect, mtm: MainThreadMarker) {
        let place = beside_list(settings, visible_around(settings, mtm), CARD_SIZE);
        self.window.setFrame_display(ns_rect(place), true);
        if !self.is_shown.replace(true) {
            fade_in(&self.window);
        }
    }

    fn hide(&self) {
        if self.is_shown.replace(false) {
            fade_out(&self.window);
        }
    }

    fn leave(&self) {
        if let Some(looks) = self.looks.take() {
            looks.invalidate();
        }
        self.was_settings_open.set(false);
        self.hide();
    }
}
