use std::ptr::NonNull;

use objc2_application_services::{AXError, AXUIElement, AXValue, AXValueType};
use objc2_core_foundation::{CFRange, CFRetained, CFString, CFType};
use retouche_core::selecting::SelectedText;

use super::attributes::{Attribute, answer, attribute, list, read, text, url};

/// Each is asked about on its own, again at each look.
const MAX_FILES: usize = 30;
/// A row of a list has a cell, which has the icon and the name of the file.
const FILE_WITHIN: usize = 2;

/// `None` when the app can't tell what is selected, `Some(None)` when nothing is.
pub(super) fn selection(element: &AXUIElement) -> Option<Attribute> {
    let name = CFString::from_static_str("AXSelectedText");
    // SAFETY: The text is there for the call to write in, and ours to release.
    match unsafe { answer(|selected| element.copy_attribute_value(&name, selected)) } {
        Ok(selected) => Some(Some(selected)),
        Err(AXError::Success | AXError::NoValue) => Some(None),
        Err(_) => None,
    }
}

/// One character more than is kept, which tells that there is more. `None` for a selection short
/// enough to be asked whole.
pub(super) fn start_of_long_selection(element: &AXUIElement) -> Option<String> {
    let mut range = read(
        attribute(element, "AXSelectedTextRange"),
        AXValueType::CFRange,
        CFRange {
            location: 0,
            length: 0,
        },
    );
    let kept = isize::try_from(SelectedText::MAX_CHARACTERS).ok()?;
    if range.length <= kept {
        return None;
    }
    range.length = kept + 1;
    // SAFETY: The type is that of `range`, which is copied.
    let start = unsafe { AXValue::new(AXValueType::CFRange, NonNull::from(&mut range).cast()) }?;
    text_of("AXStringForRange", &start, element)
}

/// The paths of the files selected in a folder, on the desktop or in a panel that opens files.
/// `None` in what lists no file.
pub(super) fn selected_files(folder: &AXUIElement) -> Option<Vec<String>> {
    let selected = ["AXSelectedChildren", "AXSelectedRows"]
        .into_iter()
        .find_map(|name| attribute(folder, name))?;
    let selected = list::<AXUIElement>(Some(selected));
    let files: Vec<_> = selected
        .iter()
        .take(MAX_FILES)
        .filter_map(|item| path_in(item, FILE_WITHIN))
        .collect();
    (selected.is_empty() || !files.is_empty()).then_some(files)
}

fn path_in(item: &CFRetained<AXUIElement>, depth: usize) -> Option<String> {
    let file = url(attribute(item, "AXURL")).and_then(|url| url.to_file_path().ok());
    if let Some(file) = file {
        return Some(file.to_string_lossy().into_owned());
    }
    let inside = depth.checked_sub(1)?;
    list::<AXUIElement>(attribute(item, "AXChildren"))
        .iter()
        .find_map(|child| path_in(child, inside))
}

/// The text the app has at `range`, which is one of its own kind.
pub(super) fn text_of(
    question: &'static str,
    range: &CFType,
    element: &AXUIElement,
) -> Option<String> {
    let question = CFString::from_static_str(question);
    // SAFETY: The text is there for the call to write in, and ours to release.
    let found = unsafe {
        answer(|found| element.copy_parameterized_attribute_value(&question, range, found))
    };
    text(found.ok())
}
