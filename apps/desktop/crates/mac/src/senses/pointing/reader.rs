use std::collections::HashSet;
use std::sync::{Mutex, PoisonError};

use objc2_application_services::AXUIElement;
use objc2_core_foundation::CFRetained;
use retouche_core::geometry::{Point, whole};
use retouche_core::pointing::{
    ElementDescription, ScreenNode, Sighting, kept_address, pointed_target,
};
use retouche_core::recording::{Place, PointedApp, PointedPage};
use retouche_core::selecting::{SelectedText, selected_text_around};
use retouche_core::senses::InFront;

use super::node::AXNode;
use super::window::WindowUnderPointer;

/// Asks the apps on screen what they show.
///
/// The locks are never held while an app answers, so one that hangs holds back nobody else.
#[derive(Default)]
pub(in crate::senses) struct ElementReader {
    asked: Mutex<HashSet<i32>>,
    visit: Mutex<Visit>,
}

/// How long the pointer has been on one element, as a number that changes with it.
#[derive(Default)]
struct Visit {
    number: u64,
    target: Option<Target>,
}

struct Target(CFRetained<AXUIElement>);

// SAFETY: An `AXUIElement` never changes, and only names an element of another process. It is
// compared here, and counted, both of which any thread can do.
#[expect(clippy::non_send_fields_in_send_ty, reason = "said just above")]
unsafe impl Send for Target {}

impl ElementReader {
    pub(in crate::senses) fn sighting(&self, window: WindowUnderPointer) -> Option<Sighting> {
        let target = pointed_target(self.app(window.pid).deepest(window.pointer)?);
        let description = ElementDescription::of(&target);
        Some(Sighting {
            visit: self.visit_to(&target),
            pointer: Point {
                x: whole(window.pointer.x),
                y: whole(window.pointer.y),
            },
            place: Place {
                app: window.app,
                page: description.page,
                window: window.title,
                ..Place::default()
            },
            window_frame: window.frame,
            element: description.element,
            inside: description.inside,
        })
    }

    /// The window that has the keyboard in the app in front, the tab or document it shows, and what
    /// is selected there.
    pub(in crate::senses) fn in_front(&self, app: PointedApp, pid: i32) -> InFront {
        let front = self.app(pid);
        InFront {
            place: place_in(front.focused_window().as_ref(), app),
            selected: front
                .focused_element()
                .map_or(SelectedText::Hidden, |focused| {
                    selected_text_around(&focused)
                }),
        }
    }

    fn app(&self, pid: i32) -> AXNode {
        let app = AXNode::app(pid);
        let is_new = self
            .asked
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .insert(pid);
        if is_new {
            app.ask_for_pages();
        }
        app
    }

    fn visit_to(&self, target: &AXNode) -> u64 {
        let mut visit = self.visit.lock().unwrap_or_else(PoisonError::into_inner);
        let is_same = visit
            .target
            .as_ref()
            .is_some_and(|last| last.0 == *target.element());
        if !is_same {
            visit.target = Some(Target(target.element().clone()));
            visit.number += 1;
        }
        visit.number
    }
}

fn place_in(window: Option<&AXNode>, app: PointedApp) -> Place {
    let address = window
        .and_then(AXNode::document)
        .and_then(|document| kept_address(&document));
    Place {
        app,
        page: address.map(|url| PointedPage {
            folder: None,
            title: None,
            url,
        }),
        window: window.and_then(ScreenNode::name),
        ..Place::default()
    }
}
