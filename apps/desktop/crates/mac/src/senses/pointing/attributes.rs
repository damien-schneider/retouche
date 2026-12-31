use std::ptr::{self, NonNull};

use objc2::Encode;
use objc2_application_services::{
    AXCopyMultipleAttributeOptions, AXError, AXUIElement, AXValue, AXValueType,
};
use objc2_core_foundation::{
    CFArray, CFRetained, CFString, CFType, CFURL, CGPoint, CGSize, ConcreteType, Type,
};
use retouche_core::geometry::Rect;
use url::Url;

pub(super) type Attribute = Option<CFRetained<CFType>>;

/// The names of attributes asked in one question. Each question goes to the other app and back, so
/// one for each attribute would make a page take as many times longer.
pub(super) struct Question<const COUNT: usize>(CFRetained<CFArray<CFString>>);

impl<const COUNT: usize> Question<COUNT> {
    pub(super) fn new(names: [&'static str; COUNT]) -> Self {
        Self(CFArray::from_retained_objects(
            &names.map(CFString::from_static_str),
        ))
    }

    /// An attribute the element has not is answered with an error in its place, which is then no
    /// text, no element and no frame.
    pub(super) fn ask(&self, element: &AXUIElement) -> [Attribute; COUNT] {
        // SAFETY: The names are texts. The answers are ours to release, and each is an object.
        let answers = unsafe {
            answer(|answers| {
                element.copy_multiple_attribute_values(
                    self.0.as_opaque(),
                    AXCopyMultipleAttributeOptions::empty(),
                    answers,
                )
            })
            .map(|answers| CFRetained::cast_unchecked::<CFArray<CFType>>(answers))
        };
        let mut answers = answers.iter().flat_map(|answers| answers.iter());
        std::array::from_fn(|_| answers.next())
    }
}

pub(super) fn attribute(element: &AXUIElement, name: &'static str) -> Attribute {
    // SAFETY: The value is there for the call to write in, and ours to release.
    unsafe { answer(|value| element.copy_attribute_value(&CFString::from_static_str(name), value)) }
        .ok()
}

/// The error is what the app answered in place of a value.
///
/// # Safety
/// On success, `ask` writes a value nobody else releases.
pub(super) unsafe fn answer<T: Type>(
    ask: impl FnOnce(NonNull<*const T>) -> AXError,
) -> Result<CFRetained<T>, AXError> {
    let mut value = ptr::null();
    let asked = ask(NonNull::from(&mut value));
    NonNull::new(value.cast_mut())
        .filter(|_| asked == AXError::Success)
        // SAFETY: As promised by whoever calls.
        .map(|value| unsafe { CFRetained::from_raw(value) })
        .ok_or(asked)
}

pub(super) fn typed<T: ConcreteType>(attribute: Attribute) -> Option<CFRetained<T>> {
    attribute?.downcast().ok()
}

/// `None` for an empty text: an app that names nothing says so that way.
pub(super) fn text(attribute: Attribute) -> Option<String> {
    let text = typed::<CFString>(attribute)?.to_string();
    (!text.is_empty()).then_some(text)
}

pub(super) fn url(attribute: Attribute) -> Option<Url> {
    let url = typed::<CFURL>(attribute)?;
    // Finder tells the number of a file rather than its path. What is no file is left as it is.
    // SAFETY: Null is allowed for the allocator and for the error.
    let with_path = unsafe { CFURL::new_file_path_url(None, Some(&url), ptr::null_mut()) };
    Url::parse(&with_path.unwrap_or(url).string().to_string()).ok()
}

pub(super) fn list<T: ConcreteType + Type>(attribute: Attribute) -> Vec<CFRetained<T>> {
    let Some(list) = typed::<CFArray>(attribute) else {
        return Vec::new();
    };
    // SAFETY: Accessibility only answers with lists of objects.
    let list = unsafe { CFRetained::cast_unchecked::<CFArray<CFType>>(list) };
    list.iter()
        .filter_map(|item| item.downcast().ok())
        .collect()
}

/// Empty for an element that has no place on screen.
pub(super) fn frame(position: Attribute, size: Attribute) -> Rect {
    let origin = read(position, AXValueType::CGPoint, CGPoint::ZERO);
    let size = read(size, AXValueType::CGSize, CGSize::ZERO);
    Rect {
        x: origin.x,
        y: origin.y,
        width: size.width,
        height: size.height,
    }
}

/// `value` stays as it is when the attribute is of another kind.
pub(super) fn read<T: Encode>(attribute: Attribute, kind: AXValueType, mut value: T) -> T {
    if let Some(stored) = typed::<AXValue>(attribute) {
        // SAFETY: `kind` names the type of `value`.
        unsafe { stored.value(kind, NonNull::from(&mut value).cast()) };
    }
    value
}

#[cfg(test)]
mod tests {
    use super::*;

    fn told(url: CFRetained<CFURL>) -> Option<Url> {
        super::url(Some(CFRetained::into(url)))
    }

    #[test]
    fn a_file_told_by_its_number_is_read_as_its_path() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().canonicalize().unwrap().join("Q3 report.pdf");
        std::fs::write(&path, "").unwrap();
        let file = CFURL::from_file_path(&path).unwrap();
        // SAFETY: As above.
        let by_number =
            unsafe { CFURL::new_file_reference_url(None, Some(&file), ptr::null_mut()) }.unwrap();
        assert!(by_number.string().to_string().contains(".file/id="));

        assert_eq!(told(by_number).unwrap().to_file_path().unwrap(), path);
    }

    #[test]
    fn the_address_of_a_page_is_left_as_it_is() {
        let address = "http://localhost:3000/cart?tab=1#total";
        let page = CFURL::from_string(None, &CFString::from_str(address), None).unwrap();
        assert_eq!(told(page).unwrap().as_str(), address);
    }
}
