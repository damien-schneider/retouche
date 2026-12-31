use std::cell::OnceCell;
use std::rc::Rc;

use objc2_application_services::AXUIElement;
use objc2_core_foundation::{CFBoolean, CFNumber, CFRetained, CFString, CGPoint};
use retouche_core::geometry::Rect;
use retouche_core::pointing::ScreenNode;
use retouche_core::selecting::{SelectableNode, SelectedText};
use url::Url;

use super::attributes::{Attribute, Question, answer, attribute, frame, list, text, typed, url};
use super::selection::{selected_files, selection, start_of_long_selection, text_of};

/// An app that hangs must not hold the recording: each question gives up after this.
const ANSWER_WITHIN: f32 = 0.1;

thread_local! {
    static STANDING: Question<2> = Question::new(["AXRole", "AXParent"]);
    static DESCRIPTION: Question<13> = Question::new([
        "AXTitle",
        "AXDescription",
        "AXPlaceholderValue",
        "AXDOMIdentifier",
        "AXDOMClassList",
        "AXPosition",
        "AXSize",
        "AXURL",
        "AXEnabled",
        "AXSelected",
        "AXExpanded",
        "AXInvalid",
        "AXRequired",
    ]);
}

/// An element of another app, read through the accessibility API.
///
/// It is asked about once, and only when needed: many elements are only passed on the way up to the
/// page.
#[derive(Clone)]
pub(super) struct AXNode(Rc<Read>);

struct Read {
    description: OnceCell<Description>,
    element: CFRetained<AXUIElement>,
    standing: OnceCell<Standing>,
}

struct Standing {
    parent: Option<AXNode>,
    role: String,
}

struct Description {
    classes: Vec<String>,
    dom_id: Option<String>,
    frame: Rect,
    name: Option<String>,
    states: Vec<&'static str>,
    url: Option<Url>,
}

impl AXNode {
    pub(super) fn app(pid: i32) -> Self {
        // SAFETY: Any number will do: that of no process gives an element that never answers.
        Self::answering_in_time(unsafe { AXUIElement::new_application(pid) })
    }

    fn answering_in_time(element: CFRetained<AXUIElement>) -> Self {
        // SAFETY: The element is alive.
        unsafe { element.set_messaging_timeout(ANSWER_WITHIN) };
        Self(Rc::new(Read {
            description: OnceCell::new(),
            element,
            standing: OnceCell::new(),
        }))
    }

    /// Electron apps describe their pages only once asked. Others refuse, which changes nothing.
    pub(super) fn ask_for_pages(&self) {
        let name = CFString::from_static_str("AXManualAccessibility");
        // SAFETY: The attribute takes a boolean, which it is given.
        unsafe {
            self.element()
                .set_attribute_value(&name, CFBoolean::new(true))
        };
    }

    #[expect(clippy::cast_possible_truncation, reason = "a place on screen fits")]
    pub(super) fn deepest(&self, at: CGPoint) -> Option<Self> {
        // SAFETY: The element is there for the call to write in, and ours to release.
        let found = unsafe {
            answer(|found| {
                self.element()
                    .copy_element_at_position(at.x as f32, at.y as f32, found)
            })
        };
        found.ok().map(Self::answering_in_time)
    }

    pub(super) fn element(&self) -> &CFRetained<AXUIElement> {
        &self.0.element
    }

    pub(super) fn focused_window(&self) -> Option<Self> {
        typed(attribute(self.element(), "AXFocusedWindow")).map(Self::answering_in_time)
    }

    pub(super) fn focused_element(&self) -> Option<Self> {
        typed(attribute(self.element(), "AXFocusedUIElement")).map(Self::answering_in_time)
    }

    /// What a window shows: the page of the active tab in a browser, the open file elsewhere.
    pub(super) fn document(&self) -> Option<Url> {
        Url::parse(&text(attribute(self.element(), "AXDocument"))?).ok()
    }

    /// Asked only of what can be on or off: elsewhere the value can be what someone typed.
    fn switched(&self) -> Option<&'static str> {
        if !["check box", "radio button", "switch"].contains(&self.role().as_str()) {
            return None;
        }
        let value = attribute(self.element(), "AXValue")?;
        let is_on = value
            .downcast_ref::<CFBoolean>()
            .map(|on| i32::from(on.as_bool()));
        match is_on.or_else(|| value.downcast_ref::<CFNumber>()?.as_i32())? {
            0 => Some("off"),
            1 => Some("on"),
            _ => Some("mixed"),
        }
    }

    fn standing(&self) -> &Standing {
        self.0.standing.get_or_init(|| {
            let [role, parent] = STANDING.with(|question| question.ask(self.element()));
            Standing {
                parent: typed(parent).map(Self::answering_in_time),
                role: text(role).map_or_else(String::new, |role| plain_role(&role)),
            }
        })
    }

    fn description(&self) -> &Description {
        self.0.description.get_or_init(|| {
            let [
                title,
                label,
                placeholder,
                dom_id,
                classes,
                position,
                size,
                address,
                enabled,
                selected,
                expanded,
                invalid,
                required,
            ] = DESCRIPTION.with(|question| question.ask(self.element()));
            Description {
                classes: list::<CFString>(classes)
                    .iter()
                    .map(ToString::to_string)
                    .collect(),
                dom_id: text(dom_id),
                frame: frame(position, size),
                name: text(title)
                    .or_else(|| text(label))
                    .or_else(|| text(placeholder)),
                states: [
                    said_when(is_true(enabled) == Some(false), "disabled"),
                    said_when(is_true(selected) == Some(true), "selected"),
                    is_true(expanded).map(|is_open| if is_open { "expanded" } else { "collapsed" }),
                    // The mistakes of a spelling checker have a word of their own.
                    said_when(text(invalid).as_deref() == Some("true"), "invalid"),
                    said_when(is_true(required) == Some(true), "required"),
                ]
                .into_iter()
                .flatten()
                .collect(),
                url: url(address),
            }
        })
    }
}

impl ScreenNode for AXNode {
    fn role(&self) -> String {
        self.standing().role.clone()
    }

    fn name(&self) -> Option<String> {
        self.description().name.clone()
    }

    /// Asked on its own, only when core wants it: in a field, it is what someone typed.
    fn value(&self) -> Option<String> {
        text(attribute(self.element(), "AXValue"))
    }

    fn dom_id(&self) -> Option<String> {
        self.description().dom_id.clone()
    }

    fn classes(&self) -> Vec<String> {
        self.description().classes.clone()
    }

    fn frame(&self) -> Rect {
        self.description().frame
    }

    fn url(&self) -> Option<Url> {
        self.description().url.clone()
    }

    fn states(&self) -> Vec<&'static str> {
        let mut states = self.description().states.clone();
        states.extend(self.switched());
        states
    }

    fn parent(&self) -> Option<Self> {
        self.standing().parent.clone()
    }

    fn children(&self) -> Vec<Self> {
        list(attribute(self.element(), "AXChildren"))
            .into_iter()
            .map(Self::answering_in_time)
            .collect()
    }
}

impl SelectableNode for AXNode {
    fn selected_text(&self) -> SelectedText {
        // Everything selected in a terminal can be megabytes, asked again at each look.
        if let Some(start) = start_of_long_selection(self.element()) {
            return SelectedText::from_answer(Some(&start));
        }
        let selected = selection(self.element()).map(text);
        if let Some(Some(selected)) = &selected {
            return SelectedText::from_answer(Some(selected));
        }
        let files = selected_files(self.element()).map(|files| files.join("\n"));
        match (selected, files) {
            (None, None) => SelectedText::Hidden,
            (_, files) => SelectedText::from_answer(files.as_deref()),
        }
    }

    fn selected_text_in_page(&self) -> SelectedText {
        let selected = attribute(self.element(), "AXSelectedTextMarkerRange")
            .and_then(|range| text_of("AXStringForTextMarkerRange", &range, self.element()));
        SelectedText::from_answer(selected.as_deref())
    }
}

fn is_true(attribute: Attribute) -> Option<bool> {
    typed::<CFBoolean>(attribute).map(|value| value.as_bool())
}

fn said_when(is_so: bool, state: &'static str) -> Option<&'static str> {
    is_so.then_some(state)
}

/// `AXStaticText` is "static text".
fn plain_role(role: &str) -> String {
    let name = role.strip_prefix("AX").unwrap_or(role);
    let mut plain = String::with_capacity(name.len() + 2);
    let mut follows_lowercase = false;
    for letter in name.chars() {
        if follows_lowercase && letter.is_ascii_uppercase() {
            plain.push(' ');
        }
        follows_lowercase = letter.is_ascii_lowercase();
        plain.push(letter.to_ascii_lowercase());
    }
    plain
}

#[cfg(test)]
mod tests {
    use super::plain_role;

    #[test]
    fn a_role_is_said_in_plain_words() {
        for (role, plain) in [
            ("AXButton", "button"),
            ("AXStaticText", "static text"),
            ("AXWebArea", "web area"),
            ("AXPopUpButton", "pop up button"),
            ("AXURLField", "urlfield"),
            ("", ""),
        ] {
            assert_eq!(plain_role(role), plain);
        }
    }
}
