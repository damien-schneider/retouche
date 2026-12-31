use std::sync::atomic::{AtomicBool, Ordering};

use objc2::rc::Retained;
use objc2::runtime::{AnyObject, NSObjectProtocol};
use objc2::{ClassType, MainThreadMarker, MainThreadOnly, define_class, msg_send, sel};
use objc2_app_kit::{
    NSBackingStoreType, NSColor, NSEventType, NSPanel, NSResponder, NSScreen, NSWindow,
    NSWindowCollectionBehavior, NSWindowLevel, NSWindowStyleMask,
    NSWindowWillMiniaturizeNotification,
};
use objc2_foundation::{NSNotificationCenter, NSRect};

use crate::surface::HostedPage;

/// The room of the two fields Tauri's window keeps, never read here. Without it the classes differ in
/// size, and swapping them stops the app.
type RoomOfTauriFields = [u8; 2];

/// Drawn whole by Retouche.
pub(in crate::surface) const FLOATING: NSWindowStyleMask =
    NSWindowStyleMask::Borderless.union(NSWindowStyleMask::NonactivatingPanel);
/// With the buttons, the edges and the corners of the system, over a page as big as the window.
pub(in crate::surface) const TITLED: NSWindowStyleMask = NSWindowStyleMask::Titled
    .union(NSWindowStyleMask::Closable)
    .union(NSWindowStyleMask::Miniaturizable)
    .union(NSWindowStyleMask::Resizable)
    .union(NSWindowStyleMask::FullSizeContentView)
    .union(NSWindowStyleMask::NonactivatingPanel);

/// Whether the bar has something to type in. The window was made before its class: no field of ours was
/// ever set in it.
static BAR_TAKES_KEYBOARD: AtomicBool = AtomicBool::new(false);

define_class!(
    /// Draws its glass as the window in use does.
    ///
    /// In every other window macOS turns Liquid Glass into a gray blur, and offers no way out of it.
    /// These two questions are its own, not public: were they renamed, the blur would be back, and
    /// nothing else would change.
    // SAFETY: NSPanel asks nothing of its subclasses, and this one has no `Drop`.
    #[unsafe(super(NSPanel))]
    #[thread_kind = MainThreadOnly]
    #[name = "RetoucheActivePanel"]
    #[derive(Debug)]
    pub(in crate::surface) struct ActivePanel;

    impl ActivePanel {
        #[unsafe(method(_hasActiveAppearance))]
        fn has_active_appearance(&self) -> bool {
            true
        }

        #[unsafe(method(_hasActiveAppearanceIgnoringKeyFocus))]
        fn has_active_appearance_without_keyboard(&self) -> bool {
            true
        }
    }
);

define_class!(
    /// Leaves the keyboard to the app the person works in, except while there is something to type.
    // SAFETY: As `ActivePanel`.
    #[unsafe(super(ActivePanel))]
    #[thread_kind = MainThreadOnly]
    #[name = "RetoucheBarPanel"]
    #[ivars = RoomOfTauriFields]
    #[derive(Debug)]
    pub(in crate::surface) struct BarPanel;

    impl BarPanel {
        #[unsafe(method(canBecomeKeyWindow))]
        fn can_become_key(&self) -> bool {
            BAR_TAKES_KEYBOARD.load(Ordering::Relaxed)
        }

        /// As its window shows, macOS hands the keyboard to the page, which lights its first button. A
        /// click must hand it over, or it goes no further.
        #[unsafe(method(makeFirstResponder:))]
        fn hand_keyboard_to(&self, responder: Option<&NSResponder>) -> bool {
            let is_wanted = responder.is_none() || self.canBecomeKeyWindow() || self.is_clicked();
            // SAFETY: As NSWindow declares it.
            is_wanted && unsafe { msg_send![super(self), makeFirstResponder: responder] }
        }

        /// What WebKit asks before it tells a page about the pointer. The truth would leave the buttons
        /// dark under it, and without their tooltips.
        #[unsafe(method(isKeyWindow))]
        fn is_key(&self) -> bool {
            true
        }

        /// macOS would push the bar down when its clear margin goes past the top of the screen.
        #[unsafe(method(constrainFrameRect:toScreen:))]
        fn constrain_frame(&self, frame: NSRect, _screen: Option<&NSScreen>) -> NSRect {
            frame
        }
    }
);

impl BarPanel {
    fn is_clicked(&self) -> bool {
        let pressed = [
            NSEventType::LeftMouseDown,
            NSEventType::RightMouseDown,
            NSEventType::OtherMouseDown,
        ];
        self.currentEvent()
            .is_some_and(|event| pressed.contains(&event.r#type()))
    }
}

define_class!(
    /// Takes the keyboard as any window does, without putting Retouche in front.
    // SAFETY: As `BarPanel`.
    #[unsafe(super(NSPanel))]
    #[thread_kind = MainThreadOnly]
    #[name = "RetoucheReadingPanel"]
    #[ivars = RoomOfTauriFields]
    #[derive(Debug)]
    pub(in crate::surface) struct ReadingPanel;

    impl ReadingPanel {
        #[unsafe(method(canBecomeKeyWindow))]
        fn can_become_key(&self) -> bool {
            true
        }

        /// Retouche is not in the Dock: the bar is what its window shrinks into. Told as any window
        /// tells it, for whoever does it.
        #[unsafe(method(miniaturize:))]
        fn shrink(&self, _sender: Option<&AnyObject>) {
            // SAFETY: A constant of AppKit, told by the window it is about.
            unsafe {
                NSNotificationCenter::defaultCenter().postNotificationName_object(
                    NSWindowWillMiniaturizeNotification,
                    Some(self.as_ref()),
                );
            }
        }

        #[unsafe(method(constrainFrameRect:toScreen:))]
        fn constrain_frame(&self, frame: NSRect, _screen: Option<&NSScreen>) -> NSRect {
            frame
        }
    }
);

/// Returns whether it could until now.
pub(in crate::surface) fn let_bar_take_keyboard(takes: bool) -> bool {
    BAR_TAKES_KEYBOARD.swap(takes, Ordering::Relaxed)
}

/// Turns the window Tauri made into a panel, on top of every app and in every space.
///
/// Only a panel can be used without its app coming to the front, and Tauri makes none. Its page is
/// left out of it, for each surface to put where it goes.
pub(in crate::surface) fn become_panel<Panel: ClassType>(
    page: &HostedPage,
    style: NSWindowStyleMask,
) -> Retained<NSWindow> {
    let window = page.window.clone();
    // WebKit watches the window its page is in, which macOS does with a class of its own. Swapped
    // meanwhile, WebKit would crash as it stops.
    page.web_view.removeFromSuperview();
    let object: &AnyObject = window.as_ref();
    // SAFETY: NSPanel is as big as NSWindow, and both classes keep the room of Tauri's fields, so
    // everything stays where it was. objc2 checks the sizes. Tauri only loses its own overrides, which
    // these panels replace.
    unsafe { AnyObject::set_class(object, Panel::class()) };
    window.setStyleMask(style);
    never_activate(&window);
    window.setMovableByWindowBackground(false);
    float_clear(&window);
    window
}

/// macOS only tells the window server about the style a panel is born with.
fn never_activate(window: &NSWindow) {
    if window.respondsToSelector(sel!(_setPreventsActivation:)) {
        // SAFETY: It answers to it, and takes a BOOL.
        let () = unsafe { msg_send![window, _setPreventsActivation: true] };
    }
}

/// A clear one of ours, over every app.
pub(in crate::surface) fn clear_panel(
    level: NSWindowLevel,
    mtm: MainThreadMarker,
) -> Retained<ActivePanel> {
    let panel = ActivePanel::alloc(mtm).set_ivars(());
    // SAFETY: As NSPanel declares it.
    let panel: Retained<ActivePanel> = unsafe {
        msg_send![
            super(panel),
            initWithContentRect: NSRect::ZERO,
            styleMask: FLOATING,
            backing: NSBackingStoreType::Buffered,
            defer: true,
        ]
    };
    float_clear(&panel);
    panel.setLevel(level);
    // SAFETY: It is only ever released by whoever asked for it.
    unsafe { panel.setReleasedWhenClosed(false) };
    panel
}

fn float_clear(window: &NSWindow) {
    window.setBackgroundColor(Some(&NSColor::clearColor()));
    window.setOpaque(false);
    window.setHasShadow(false);
    window.setHidesOnDeactivate(false);
    window.setCollectionBehavior(
        NSWindowCollectionBehavior::CanJoinAllSpaces
            | NSWindowCollectionBehavior::FullScreenAuxiliary
            | NSWindowCollectionBehavior::IgnoresCycle
            | NSWindowCollectionBehavior::Stationary,
    );
}
