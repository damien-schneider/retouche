use unicode_segmentation::UnicodeSegmentation;

use super::ScreenNode;
use super::address::{kept_address, kept_target};
use super::roles::{TEXT, ancestry, is_control, is_field, is_page, is_root};
use crate::recording::{PointedElement, PointedPage, SurroundingElement};

const MAX_STEPS_TO_CONTROL: usize = 6;
const MAX_SURROUNDINGS: usize = 3;
const MAX_LABEL_CHARACTERS: usize = 200;
const MAX_TEXT_NODES: usize = 60;

/// What a recording keeps of the element under the pointer.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ElementDescription {
    pub element: PointedElement,
    /// The elements around it, nearest first.
    pub inside: Vec<SurroundingElement>,
    pub page: Option<PointedPage>,
}

impl ElementDescription {
    #[must_use]
    pub fn of(target: &impl ScreenNode) -> Self {
        let ancestry: Vec<_> = ancestry(target.clone()).collect();
        let inside = ancestry
            .iter()
            .skip(1)
            .take_while(|(_, role)| !is_root(role))
            .filter_map(|(node, role)| surrounding(node, role))
            .take(MAX_SURROUNDINGS)
            .collect();
        let page = ancestry
            .iter()
            .find(|(_, role)| is_page(role))
            .and_then(|(page, _)| pointed_page(page));
        // A paragraph of a long editor is an element of its own, and what it says was typed.
        let is_in_field = ancestry.iter().skip(1).any(|(_, role)| is_field(role));
        Self {
            element: pointed_element(target, is_in_field),
            inside,
            page,
        }
    }
}

/// The element someone means when they point at `hit`, the deepest one under the pointer.
#[must_use]
pub fn pointed_target<N: ScreenNode>(hit: N) -> N {
    let control = ancestry(hit.clone())
        .take(MAX_STEPS_TO_CONTROL)
        .take_while(|(_, role)| !is_root(role))
        .find(|(_, role)| is_control(role));
    if let Some((control, _)) = control {
        return control;
    }
    // On a page, a text is no element: the one that holds it has the classes.
    let is_page_text = hit.role() == TEXT && ancestry(hit.clone()).any(|(_, role)| is_page(&role));
    let holder = if is_page_text { hit.parent() } else { None };
    holder.unwrap_or(hit)
}

fn pointed_element(target: &impl ScreenNode, is_in_field: bool) -> PointedElement {
    let role = target.role();
    // The page has its address already. What an app says of the rest of it means little.
    let address = target.url().filter(|_| !is_page(&role));
    let states = if is_control(&role) {
        target.states()
    } else {
        Vec::new()
    };
    PointedElement {
        address: address.as_ref().and_then(kept_target),
        classes: target.classes(),
        frame: target.frame().into(),
        id: target.dom_id(),
        label: if is_in_field {
            String::new()
        } else {
            label(target)
        },
        role,
        states: states.into_iter().map(str::to_owned).collect(),
    }
}

/// `None` for an element that tells nothing of where it is.
fn surrounding(node: &impl ScreenNode, role: &str) -> Option<SurroundingElement> {
    let id = node.dom_id();
    let classes = node.classes();
    let label = node.name().and_then(|name| one_line(&name));
    let tells_where_it_is = id.is_some() || !classes.is_empty() || label.is_some();
    tells_where_it_is.then(|| SurroundingElement {
        classes,
        id,
        label,
        role: role.to_owned(),
    })
}

fn pointed_page(page: &impl ScreenNode) -> Option<PointedPage> {
    Some(PointedPage {
        folder: None,
        title: page.name().and_then(|name| one_line(&name)),
        url: kept_address(&page.url()?)?,
    })
}

fn label(node: &impl ScreenNode) -> String {
    node.name()
        .and_then(|name| one_line(&name))
        .or_else(|| one_line(&texts_in(node).join(" ")))
        .unwrap_or_default()
}

/// The texts a person reads in the element, first ones first. What fields hold stays out.
fn texts_in<N: ScreenNode>(node: &N) -> Vec<String> {
    let mut found = Vec::new();
    let mut to_read = vec![node.clone()];
    for _ in 0..MAX_TEXT_NODES {
        let Some(next) = to_read.pop() else { break };
        let role = next.role();
        let text = if role == TEXT { next.value() } else { None };
        if let Some(text) = text {
            found.push(text);
        } else if !is_field(&role) {
            to_read.extend(next.children().into_iter().take(MAX_TEXT_NODES).rev());
        }
    }
    found
}

fn one_line(text: &str) -> Option<String> {
    let line = text.split_whitespace().collect::<Vec<_>>().join(" ");
    let end = line.grapheme_indices(true).nth(MAX_LABEL_CHARACTERS);
    let kept = end.and_then(|(end, _)| line.get(..end)).map(str::to_owned);
    Some(kept.unwrap_or(line)).filter(|line| !line.is_empty())
}

#[cfg(test)]
mod tests {
    use std::cell::RefCell;
    use std::ptr;
    use std::rc::{Rc, Weak};

    use url::Url;

    use super::*;
    use crate::geometry::Rect;

    #[derive(Default)]
    struct Fake {
        role: &'static str,
        name: Option<&'static str>,
        value: Option<&'static str>,
        id: Option<&'static str>,
        classes: &'static [&'static str],
        states: &'static [&'static str],
        url: Option<&'static str>,
        children: Vec<Node>,
        parent: RefCell<Weak<Self>>,
    }

    #[derive(Clone)]
    struct Node(Rc<Fake>);

    impl ScreenNode for Node {
        fn role(&self) -> String {
            self.0.role.into()
        }
        fn name(&self) -> Option<String> {
            self.0.name.map(Into::into)
        }
        fn value(&self) -> Option<String> {
            self.0.value.map(Into::into)
        }
        fn dom_id(&self) -> Option<String> {
            self.0.id.map(Into::into)
        }
        fn classes(&self) -> Vec<String> {
            self.0.classes.iter().map(ToString::to_string).collect()
        }
        fn frame(&self) -> Rect {
            Rect::default()
        }
        fn url(&self) -> Option<Url> {
            self.0.url.map(|url| Url::parse(url).unwrap())
        }
        fn states(&self) -> Vec<&'static str> {
            self.0.states.to_vec()
        }
        fn parent(&self) -> Option<Self> {
            self.0.parent.borrow().upgrade().map(Self)
        }
        fn children(&self) -> Vec<Self> {
            self.0.children.clone()
        }
    }

    fn node(fake: Fake) -> Node {
        let node = Rc::new(fake);
        for child in &node.children {
            *child.0.parent.borrow_mut() = Rc::downgrade(&node);
        }
        Node(node)
    }

    fn around(role: &'static str, children: Vec<Node>) -> Node {
        node(Fake {
            role,
            children,
            ..Fake::default()
        })
    }

    fn named(role: &'static str, name: &'static str) -> Node {
        node(Fake {
            role,
            name: Some(name),
            ..Fake::default()
        })
    }

    fn text(value: &'static str) -> Node {
        node(Fake {
            role: "static text",
            value: Some(value),
            ..Fake::default()
        })
    }

    fn page(child: Node) -> Node {
        node(Fake {
            role: "web area",
            name: Some("Settings"),
            url: Some("http://localhost:3000/settings"),
            children: vec![child],
            ..Fake::default()
        })
    }

    #[test]
    fn a_button_is_meant_when_the_pointer_is_on_the_icon_in_it() {
        let icon = around("image", vec![]);
        let button = node(Fake {
            role: "button",
            name: Some("Save"),
            classes: &["btn"],
            children: vec![around("group", vec![icon.clone()])],
            ..Fake::default()
        });
        let _root = page(button);

        let element = ElementDescription::of(&pointed_target(icon)).element;
        assert_eq!(element.role, "button");
        assert_eq!(element.label, "Save");
        assert_eq!(element.classes, ["btn"]);
    }

    #[test]
    fn the_paragraph_of_a_page_is_meant_and_not_the_bare_text_in_it() {
        let price = text("19 € per\n month");
        let _root = page(node(Fake {
            role: "group",
            classes: &["price"],
            children: vec![price.clone()],
            ..Fake::default()
        }));

        let element = ElementDescription::of(&pointed_target(price)).element;
        assert_eq!(element.classes, ["price"]);
        assert_eq!(element.label, "19 € per month");
    }

    #[test]
    fn the_text_itself_is_meant_in_a_native_app_where_nothing_else_names_it() {
        let groceries = text("Groceries");
        let _window = around("window", vec![around("group", vec![groceries.clone()])]);

        let target = pointed_target(groceries.clone());
        assert!(ptr::eq(Rc::as_ptr(&target.0), Rc::as_ptr(&groceries.0)));
    }

    #[test]
    fn it_says_where_it_is_up_to_the_page_and_never_past_it() {
        let button = named("button", "Save");
        let form = node(Fake {
            role: "group",
            id: Some("profile"),
            children: vec![around("group", vec![button.clone()])],
            ..Fake::default()
        });
        let tabs = node(Fake {
            role: "group",
            id: Some("tabs"),
            children: vec![page(form)],
            ..Fake::default()
        });
        let _browser = around("window", vec![tabs]);

        let description = ElementDescription::of(&button);
        let ids: Vec<_> = description
            .inside
            .iter()
            .map(|around| around.id.as_deref())
            .collect();
        assert_eq!(ids, [Some("profile")]);
        assert_eq!(description.page.unwrap().title.unwrap(), "Settings");
    }

    #[test]
    fn a_label_is_cut_at_200_characters() {
        let long = "é".repeat(201).leak();
        assert_eq!(
            ElementDescription::of(&named("button", long)).element.label,
            "é".repeat(200)
        );
    }

    #[test]
    fn what_someone_typed_in_the_field_they_point_at_is_never_kept() {
        for role in ["text field", "secure text field", "text area", "combo box"] {
            let typed = text("hunter2");
            let _root = page(node(Fake {
                role,
                name: Some("Password"),
                value: Some("hunter2"),
                children: vec![typed.clone()],
                ..Fake::default()
            }));

            let label = ElementDescription::of(&pointed_target(typed)).element.label;
            assert_eq!(label, "Password", "{role}");
        }
    }

    fn unnamed_field() -> Node {
        node(Fake {
            role: "text field",
            value: Some("hunter2"),
            children: vec![text("hunter2")],
            ..Fake::default()
        })
    }

    #[test]
    fn what_someone_typed_in_a_field_without_a_name_is_never_kept() {
        assert_eq!(ElementDescription::of(&unnamed_field()).element.label, "");
    }

    #[test]
    fn a_paragraph_someone_typed_deep_in_an_editor_is_never_kept() {
        let paragraph = named("group", "hunter2");
        let blocks = (0..8).fold(paragraph.clone(), |inner, _| around("group", vec![inner]));
        let _root = page(around("text area", vec![blocks]));

        let element = ElementDescription::of(&pointed_target(paragraph)).element;
        assert_eq!(
            (element.role.as_str(), element.label.as_str()),
            ("group", "")
        );
    }

    /// The address of a file, then its path.
    #[cfg(not(windows))]
    const LOGO: (&str, &str) = ("file:///Users/sam/My%20logo.png", "/Users/sam/My logo.png");
    #[cfg(windows)]
    const LOGO: (&str, &str) = (
        "file:///C:/Users/sam/My%20logo.png",
        r"C:\Users\sam\My logo.png",
    );

    #[test]
    fn a_link_an_image_or_a_file_says_what_it_leads_to_without_what_can_carry_a_secret() {
        for (address, kept) in [
            ("https://shop.test/a?token=abc", Some("https://shop.test/a")),
            (
                "http://localhost:3000/_next/image?url=%2Flogo.png",
                Some("http://localhost:3000/_next/image?url=%2Flogo.png"),
            ),
            (LOGO.0, Some(LOGO.1)),
            ("data:image/png;base64,aGk=", None),
            ("mailto:sam@shop.test", None),
        ] {
            let image = node(Fake {
                role: "image",
                url: Some(address),
                ..Fake::default()
            });
            let element = ElementDescription::of(&image).element;
            assert_eq!(element.address.as_deref(), kept, "{address}");
        }
    }

    #[test]
    fn a_control_says_its_state_and_a_text_none() {
        let in_state = |role| {
            let disabled = node(Fake {
                role,
                states: &["disabled"],
                ..Fake::default()
            });
            ElementDescription::of(&disabled).element.states
        };
        assert_eq!(in_state("button"), ["disabled"]);
        assert_eq!(in_state("static text"), [""; 0]);
    }

    #[test]
    fn what_someone_typed_in_a_form_they_point_at_is_never_kept() {
        let form = around("group", vec![text("Password"), unnamed_field()]);
        assert_eq!(ElementDescription::of(&form).element.label, "Password");
    }

    #[test]
    fn the_parts_of_an_address_that_can_carry_a_secret_are_never_kept() {
        for (address, kept) in [
            (
                "https://sam:pass@shop.test/orders?token=abc#mail=sam@shop.test",
                "https://shop.test/orders",
            ),
            (
                "http://localhost:3000/orders?tab=paid#row-3",
                "http://localhost:3000/orders?tab=paid#row-3",
            ),
            (
                "http://shop.localhost/orders?tab=paid",
                "http://shop.localhost/orders?tab=paid",
            ),
        ] {
            let button = named("button", "Save");
            let _root = node(Fake {
                role: "web area",
                url: Some(address),
                children: vec![button.clone()],
                ..Fake::default()
            });

            assert_eq!(ElementDescription::of(&button).page.unwrap().url, kept);
        }
    }
}
