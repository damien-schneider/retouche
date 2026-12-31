use std::cell::Cell;
use std::fmt;

use objc2::rc::Retained;
use objc2::runtime::ProtocolObject;
use objc2::{
    AnyThread, DefinedClass, MainThreadMarker, MainThreadOnly, Message, define_class, msg_send, sel,
};
use objc2_app_kit::{
    NSBezelStyle, NSButton, NSColor, NSDragOperation, NSDraggingContext, NSDraggingItem,
    NSDraggingSession, NSDraggingSource, NSEvent, NSFont, NSFontWeightRegular,
    NSFontWeightSemibold, NSImage, NSImageView, NSTextField, NSView, NSWorkspace,
};
use objc2_foundation::{
    NSArray, NSBundle, NSFileManager, NSObjectProtocol, NSPoint, NSRect, NSSize, NSString, NSURL,
};

use crate::surface::parts::placement::sized;

pub(super) const CARD_SIZE: NSSize = NSSize::new(392.0, 60.0);
const ICON: NSRect = NSRect::new(NSPoint::new(12.0, 10.0), NSSize::new(40.0, 40.0));
const TITLE: NSRect = NSRect::new(NSPoint::new(60.0, 30.0), NSSize::new(288.0, 17.0));
const DETAIL: NSRect = NSRect::new(NSPoint::new(60.0, 13.0), NSSize::new(288.0, 15.0));
const CLOSE: NSRect = NSRect::new(NSPoint::new(354.0, 16.0), NSSize::new(28.0, 28.0));
const TITLE_POINTS: f64 = 13.0;
const DETAIL_POINTS: f64 = 11.0;
/// Of the card, while its icon is in the hand of the person: the list shows through.
const HELD_OPACITY: f64 = 0.25;

/// What the person drags into the list.
#[derive(Debug)]
pub(super) struct OwnApp {
    file: Retained<NSURL>,
    icon: Retained<NSImage>,
    name: Retained<NSString>,
}

/// `None` when Retouche was started from its bare program.
pub(super) fn own_app() -> Option<OwnApp> {
    let file = NSBundle::mainBundle().bundleURL();
    if file.pathExtension()?.to_string() != "app" {
        return None;
    }
    let path = file.path()?;
    Some(OwnApp {
        icon: NSWorkspace::sharedWorkspace().iconForFile(&path),
        name: NSFileManager::defaultManager().displayNameAtPath(&path),
        file,
    })
}

pub(super) struct Fields {
    app: OwnApp,
    close: Box<dyn Fn()>,
    is_held: Cell<bool>,
}

impl fmt::Debug for Fields {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("Fields")
            .field("app", &self.app)
            .field("is_held", &self.is_held)
            .finish_non_exhaustive()
    }
}

define_class!(
    /// The whole card can be taken, not only its icon.
    // SAFETY: NSView asks nothing of its subclasses, and this one has no `Drop`.
    #[unsafe(super(NSView))]
    #[thread_kind = MainThreadOnly]
    #[name = "RetoucheDragCard"]
    #[ivars = Fields]
    #[derive(Debug)]
    pub(super) struct DragCard;

    impl DragCard {
        /// System Settings has the keyboard, and keeps it.
        #[unsafe(method(acceptsFirstMouse:))]
        fn accepts_first_mouse(&self, _event: Option<&NSEvent>) -> bool {
            true
        }

        /// The texts and the icon would keep the press for themselves.
        #[unsafe(method_id(hitTest:))]
        fn hit(&self, point: NSPoint) -> Option<Retained<NSView>> {
            // SAFETY: As NSView declares it.
            let hit: Option<Retained<NSView>> = unsafe { msg_send![super(self), hitTest: point] };
            hit.map(|view| {
                if view.isKindOfClass(objc2::class!(NSButton)) {
                    view
                } else {
                    Retained::into_super(self.retain())
                }
            })
        }

        #[unsafe(method(mouseDown:))]
        fn press(&self, _event: &NSEvent) {}

        #[unsafe(method(mouseDragged:))]
        fn take(&self, event: &NSEvent) {
            if !self.is_held() {
                self.start_drag(event);
            }
        }

        #[unsafe(method(closeGuide:))]
        fn close_guide(&self, _button: &NSButton) {
            (self.ivars().close)();
        }
    }

    // SAFETY: NSObjectProtocol asks for nothing more.
    unsafe impl NSObjectProtocol for DragCard {}

    // SAFETY: Each method is as the protocol declares it.
    unsafe impl NSDraggingSource for DragCard {
        #[unsafe(method(draggingSession:sourceOperationMaskForDraggingContext:))]
        fn operations(
            &self,
            _session: &NSDraggingSession,
            _context: NSDraggingContext,
        ) -> NSDragOperation {
            NSDragOperation::Copy | NSDragOperation::Link | NSDragOperation::Generic
        }

        #[unsafe(method(draggingSession:willBeginAtPoint:))]
        fn drag_begins(&self, _session: &NSDraggingSession, _at: NSPoint) {
            self.set_held(true);
        }

        #[unsafe(method(draggingSession:endedAtPoint:operation:))]
        fn drag_ends(&self, _session: &NSDraggingSession, _at: NSPoint, _did: NSDragOperation) {
            self.set_held(false);
        }
    }
);

impl DragCard {
    pub(super) fn new(
        app: OwnApp,
        close: impl Fn() + 'static,
        mtm: MainThreadMarker,
    ) -> Retained<Self> {
        let card = Self::alloc(mtm).set_ivars(Fields {
            app,
            close: Box::new(close),
            is_held: Cell::new(false),
        });
        // SAFETY: As NSView declares it.
        let card: Retained<Self> =
            unsafe { msg_send![super(card), initWithFrame: sized(CARD_SIZE)] };
        card.furnish(mtm);
        card
    }

    pub(super) fn is_held(&self) -> bool {
        self.ivars().is_held.get()
    }

    fn furnish(&self, mtm: MainThreadMarker) {
        let app = &self.ivars().app;
        let icon = NSImageView::imageViewWithImage(&app.icon, mtm);
        icon.setFrame(ICON);
        self.addSubview(&icon);
        self.addSubview(&title(&app.name, mtm));
        self.addSubview(&detail(mtm));
        if let Some(button) = self.close_button(mtm) {
            self.addSubview(&button);
        }
    }

    fn close_button(&self, mtm: MainThreadMarker) -> Option<Retained<NSButton>> {
        let cross = NSImage::imageWithSystemSymbolName_accessibilityDescription(
            &NSString::from_str("xmark"),
            Some(&NSString::from_str("Close")),
        )?;
        // SAFETY: The card answers to `closeGuide:`, and holds the button.
        let button = unsafe {
            NSButton::buttonWithImage_target_action(
                &cross,
                Some(self),
                Some(sel!(closeGuide:)),
                mtm,
            )
        };
        button.setFrame(CLOSE);
        button.setBezelStyle(NSBezelStyle::AccessoryBarAction);
        button.setShowsBorderOnlyWhileMouseInside(true);
        Some(button)
    }

    fn start_drag(&self, event: &NSEvent) {
        let app = &self.ivars().app;
        let file = ProtocolObject::from_ref(&*app.file);
        let item = NSDraggingItem::initWithPasteboardWriter(NSDraggingItem::alloc(), file);
        // SAFETY: An image is what a dragged item shows.
        unsafe { item.setDraggingFrame_contents(ICON, Some(&app.icon)) };
        self.beginDraggingSessionWithItems_event_source(
            &NSArray::from_slice(&[&*item]),
            event,
            ProtocolObject::from_ref(self),
        );
    }

    /// Held, the card must not catch what is dropped on the list under it.
    fn set_held(&self, is_held: bool) {
        self.ivars().is_held.set(is_held);
        if let Some(window) = self.window() {
            window.setIgnoresMouseEvents(is_held);
            window.setAlphaValue(if is_held { HELD_OPACITY } else { 1.0 });
        }
    }
}

fn title(app: &NSString, mtm: MainThreadMarker) -> Retained<NSTextField> {
    // SAFETY: The constant is set for as long as the framework is loaded.
    let font = NSFont::systemFontOfSize_weight(TITLE_POINTS, unsafe { NSFontWeightSemibold });
    let title = label(&format!("Drag {app} into the list above"), &font, mtm);
    title.setFrame(TITLE);
    title
}

fn detail(mtm: MainThreadMarker) -> Retained<NSTextField> {
    // SAFETY: As above.
    let font = NSFont::systemFontOfSize_weight(DETAIL_POINTS, unsafe { NSFontWeightRegular });
    let detail = label("Already in it? Turn it on instead.", &font, mtm);
    detail.setTextColor(Some(&NSColor::secondaryLabelColor()));
    detail.setFrame(DETAIL);
    detail
}

fn label(text: &str, font: &NSFont, mtm: MainThreadMarker) -> Retained<NSTextField> {
    let label = NSTextField::labelWithString(&NSString::from_str(text), mtm);
    label.setFont(Some(font));
    label
}
