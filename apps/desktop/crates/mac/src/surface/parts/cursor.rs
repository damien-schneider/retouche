use std::ffi::{CStr, c_char, c_void};
use std::{mem, ptr};

use objc2_core_foundation::{CFBoolean, CFString, CFType};

type MainConnection = unsafe extern "C" fn() -> i32;
type SetProperty = unsafe extern "C" fn(i32, i32, &CFString, &CFType) -> i32;

unsafe extern "C" {
    fn dlsym(library: *mut c_void, name: *const c_char) -> *mut c_void;
}

/// Lets the pages show their cursors, such as the hand over a button.
///
/// macOS only listens to the cursors of the app in front, which Retouche never is, and offers no public
/// way out of it. Were these two functions gone, the arrow would stay, and nothing else would change.
pub(in crate::surface) fn set_cursor_from_behind() {
    // SAFETY: The types of both, unchanged since they were first seen in macOS 10.5.
    let (main_connection, set_property) = unsafe {
        (
            mem::transmute::<*mut c_void, Option<MainConnection>>(find(c"CGSMainConnectionID")),
            mem::transmute::<*mut c_void, Option<SetProperty>>(find(c"CGSSetConnectionProperty")),
        )
    };
    let (Some(main_connection), Some(set_property)) = (main_connection, set_property) else {
        tracing::warn!("the pages keep the arrow for a cursor");
        return;
    };
    let name = CFString::from_static_str("SetsCursorInBackground");
    // SAFETY: Both only read what they are given.
    unsafe {
        let ours = main_connection();
        set_property(ours, ours, &name, CFBoolean::new(true));
    }
}

/// Null when nothing loaded in the app has it.
fn find(name: &CStr) -> *mut c_void {
    /// `RTLD_DEFAULT` of `dlfcn.h`.
    const ANYWHERE: *mut c_void = ptr::without_provenance_mut(usize::MAX - 1);
    // SAFETY: It only reads the name.
    unsafe { dlsym(ANYWHERE, name.as_ptr()) }
}
