use super::Sighting;
use crate::recording::{Moment, RecordingEvent};

/// How long the pointer rests on an element before it counts as pointing at it.
const DWELL_MS: u64 = 350;

/// Turns what is seen under the pointer into the moments worth keeping.
#[derive(Debug, Default)]
pub struct PointerTrail {
    visit: Option<Visit>,
    moments: u32,
}

#[derive(Debug)]
struct Visit {
    sighting: Sighting,
    since_ms: u64,
    moment: Option<String>,
}

impl PointerTrail {
    /// Call it on every look at the screen: a rest is told from the time between two of them.
    pub fn saw(&mut self, sighting: Option<Sighting>, at_ms: u64) -> Option<RecordingEvent> {
        let on = |sighting: &Sighting| sighting.visit;
        let visit = self.visit.as_ref();
        if visit.map(|visit| on(&visit.sighting)) != sighting.as_ref().map(on) {
            let left = self.leave(at_ms);
            self.visit = sighting.map(|sighting| Visit {
                sighting,
                since_ms: at_ms,
                moment: None,
            });
            return left;
        }
        let is_resting = at_ms.saturating_sub(visit?.since_ms) >= DWELL_MS;
        if is_resting { self.open() } else { None }
    }

    /// A click is meant, however short the visit.
    pub fn clicked(&mut self, at_ms: u64) -> impl Iterator<Item = RecordingEvent> + use<> {
        let opened = self.open();
        let moment = self.visit.as_ref().and_then(|visit| visit.moment.clone());
        let clicked = moment.map(|moment| RecordingEvent::Clicked { at_ms, moment });
        opened.into_iter().chain(clicked)
    }

    pub fn leave(&mut self, at_ms: u64) -> Option<RecordingEvent> {
        let moment = self.visit.take()?.moment?;
        Some(RecordingEvent::Left { at_ms, moment })
    }

    /// Starts the moment of this visit, unless it has.
    fn open(&mut self) -> Option<RecordingEvent> {
        let visit = self.visit.as_mut().filter(|visit| visit.moment.is_none())?;
        self.moments += 1;
        let id = format!("m{}", self.moments);
        visit.moment = Some(id.clone());
        let seen = &visit.sighting;
        Some(RecordingEvent::Pointed(Moment {
            id,
            at_ms: visit.since_ms,
            pointer: seen.pointer,
            place: seen.place.clone(),
            element: seen.element.clone(),
            inside: seen.inside.clone(),
        }))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::geometry::{Point, Rect};
    use crate::recording::{Place, PointedApp, PointedElement};

    fn sighting(visit: u64) -> Sighting {
        Sighting {
            visit,
            pointer: Point { x: 0, y: 0 },
            place: Place {
                app: PointedApp {
                    name: "Dia".into(),
                    ..PointedApp::default()
                },
                ..Place::default()
            },
            window_frame: Rect::default(),
            element: PointedElement {
                label: format!("Button {visit}"),
                role: "button".into(),
                ..PointedElement::default()
            },
            inside: vec![],
        }
    }

    /// What an event is, without the element it is about.
    fn outline(events: impl IntoIterator<Item = RecordingEvent>) -> Vec<String> {
        let line = |event| match event {
            RecordingEvent::Pointed(moment) => {
                format!(
                    "{} {} from {}",
                    moment.id, moment.element.label, moment.at_ms
                )
            }
            RecordingEvent::Clicked { at_ms, moment } => format!("{moment} clicked at {at_ms}"),
            RecordingEvent::Left { at_ms, moment } => format!("{moment} left at {at_ms}"),
            other => format!("{other:?}"),
        };
        events.into_iter().map(line).collect()
    }

    #[test]
    fn a_moment_starts_when_the_pointer_rests_counted_from_when_it_came() {
        let mut trail = PointerTrail::default();
        assert_eq!(trail.saw(Some(sighting(1)), 100), None);
        assert_eq!(trail.saw(Some(sighting(1)), 300), None);
        assert_eq!(
            outline(trail.saw(Some(sighting(1)), 500)),
            ["m1 Button 1 from 100"]
        );
        assert_eq!(trail.saw(Some(sighting(1)), 600), None);
        assert_eq!(outline(trail.saw(None, 900)), ["m1 left at 900"]);
    }

    #[test]
    fn none_starts_for_what_the_pointer_only_crosses() {
        let mut trail = PointerTrail::default();
        for (visit, at_ms) in [(1, 100), (2, 300), (3, 600)] {
            assert_eq!(trail.saw(Some(sighting(visit)), at_ms), None);
        }
    }

    #[test]
    fn a_moment_goes_on_when_the_page_scrolls_under_the_pointer_with_its_element() {
        let mut trail = PointerTrail::default();
        trail.saw(Some(sighting(1)), 0);
        trail.saw(Some(sighting(1)), 400);
        let mut scrolled = sighting(1);
        scrolled.element.frame.y = 80;
        assert_eq!(trail.saw(Some(scrolled), 500), None);
    }

    #[test]
    fn a_moment_starts_on_a_click_however_short_the_visit() {
        let mut trail = PointerTrail::default();
        trail.saw(Some(sighting(1)), 100);
        assert_eq!(
            outline(trail.clicked(150)),
            ["m1 Button 1 from 100", "m1 clicked at 150"]
        );
        assert_eq!(
            outline(trail.saw(Some(sighting(2)), 200)),
            ["m1 left at 200"]
        );
    }

    #[test]
    fn none_starts_for_a_click_on_nothing() {
        assert_eq!(PointerTrail::default().clicked(100).count(), 0);
    }
}
