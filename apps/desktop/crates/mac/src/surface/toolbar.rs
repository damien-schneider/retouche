use std::cell::Cell;
use std::fmt;

use objc2::rc::Retained;
use objc2::runtime::{AnyObject, ProtocolObject, Sel};
use objc2::{DefinedClass, MainThreadMarker, MainThreadOnly, define_class, msg_send, sel};
use objc2_app_kit::{
    NSImage, NSToolbar, NSToolbarDelegate, NSToolbarDisplayMode,
    NSToolbarFlexibleSpaceItemIdentifier, NSToolbarItem, NSToolbarItemGroup,
    NSToolbarItemGroupSelectionMode, NSToolbarItemIdentifier,
};
use objc2_foundation::{NSArray, NSObject, NSObjectProtocol, NSString, ns_string};

/// Asked by a button at the top of the transcript.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum TranscriptAction {
    NewConversation,
    ShowExactText,
    ShowTimeline,
    ToggleList,
}

struct Reading {
    action: TranscriptAction,
    name: &'static str,
    detail: &'static str,
}

const READINGS: [Reading; 2] = [
    Reading {
        action: TranscriptAction::ShowTimeline,
        name: "Timeline",
        detail: "What you said, beside what you pointed at",
    },
    Reading {
        action: TranscriptAction::ShowExactText,
        name: "Exact text",
        detail: "What your agent reads, word for word",
    },
];

struct Button {
    id: &'static NSToolbarItemIdentifier,
    /// Of SF Symbols.
    symbol: &'static NSString,
    name: &'static NSString,
    /// One of the methods of `TranscriptButtons`.
    action: Sel,
}

pub(super) struct Fields {
    tell: Box<dyn Fn(TranscriptAction)>,
    can_start_conversation: Cell<bool>,
}

impl fmt::Debug for Fields {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.debug_struct("Fields").finish_non_exhaustive()
    }
}

define_class!(
    /// The buttons at the top of the transcript. In a toolbar, macOS floats each in its own glass over
    /// what scrolls under it, and drags the window by what is left between them.
    // SAFETY: NSObject asks nothing of its subclasses, and this one has no `Drop`.
    #[unsafe(super(NSObject))]
    #[thread_kind = MainThreadOnly]
    #[name = "RetoucheTranscriptButtons"]
    #[ivars = Fields]
    #[derive(Debug)]
    pub(super) struct TranscriptButtons;

    unsafe impl NSObjectProtocol for TranscriptButtons {}

    unsafe impl NSToolbarDelegate for TranscriptButtons {
        #[unsafe(method_id(toolbar:itemForItemIdentifier:willBeInsertedIntoToolbar:))]
        fn item(
            &self,
            _toolbar: &NSToolbar,
            id: &NSToolbarItemIdentifier,
            _is_inserted: bool,
        ) -> Option<Retained<NSToolbarItem>> {
            if id == list_id() {
                Some(self.list_button())
            } else if id == new_id() {
                Some(self.new_button())
            } else if id == reading_id() {
                Some(self.reading_picker().into_super())
            } else {
                None
            }
        }

        #[unsafe(method_id(toolbarDefaultItemIdentifiers:))]
        fn shown_items(&self, _toolbar: &NSToolbar) -> Retained<NSArray<NSToolbarItemIdentifier>> {
            item_ids()
        }

        #[unsafe(method_id(toolbarAllowedItemIdentifiers:))]
        fn allowed_items(&self, _toolbar: &NSToolbar) -> Retained<NSArray<NSToolbarItemIdentifier>> {
            item_ids()
        }
    }

    impl TranscriptButtons {
        /// macOS asks it of each item, to dim the ones that would do nothing.
        #[unsafe(method(validateToolbarItem:))]
        fn is_enabled(&self, item: &NSToolbarItem) -> bool {
            &*item.itemIdentifier() != new_id() || self.ivars().can_start_conversation.get()
        }

        #[unsafe(method(startConversation:))]
        fn start_conversation(&self, _sender: Option<&AnyObject>) {
            (self.ivars().tell)(TranscriptAction::NewConversation);
        }

        #[unsafe(method(toggleList:))]
        fn toggle_list(&self, _sender: Option<&AnyObject>) {
            (self.ivars().tell)(TranscriptAction::ToggleList);
        }

        #[unsafe(method(pickReading:))]
        fn pick_reading(&self, sender: &NSToolbarItemGroup) {
            let picked = usize::try_from(sender.selectedIndex())
                .ok()
                .and_then(|index| READINGS.get(index));
            if let Some(reading) = picked {
                (self.ivars().tell)(reading.action);
            }
        }
    }
);

impl TranscriptButtons {
    pub(super) fn new(
        tell: impl Fn(TranscriptAction) + 'static,
        mtm: MainThreadMarker,
    ) -> Retained<Self> {
        let buttons = Self::alloc(mtm).set_ivars(Fields {
            tell: Box::new(tell),
            can_start_conversation: Cell::new(true),
        });
        // SAFETY: As NSObject declares it.
        unsafe { msg_send![super(buttons), init] }
    }

    pub(super) fn let_conversation_start(&self, can: bool, toolbar: &NSToolbar) {
        self.ivars().can_start_conversation.set(can);
        toolbar.validateVisibleItems();
    }

    /// It does not keep `self` alive.
    pub(super) fn toolbar(&self) -> Retained<NSToolbar> {
        let toolbar = NSToolbar::initWithIdentifier(
            NSToolbar::alloc(self.mtm()),
            ns_string!("retouche.transcript"),
        );
        toolbar.setDelegate(Some(ProtocolObject::from_ref(self)));
        toolbar.setDisplayMode(NSToolbarDisplayMode::IconOnly);
        toolbar.setAllowsDisplayModeCustomization(false);
        toolbar
    }

    fn list_button(&self) -> Retained<NSToolbarItem> {
        self.button(&Button {
            id: list_id(),
            symbol: ns_string!("sidebar.leading"),
            name: ns_string!("Show or hide your conversations"),
            action: sel!(toggleList:),
        })
    }

    fn new_button(&self) -> Retained<NSToolbarItem> {
        self.button(&Button {
            id: new_id(),
            symbol: ns_string!("square.and.pencil"),
            name: ns_string!("New conversation"),
            action: sel!(startConversation:),
        })
    }

    fn button(&self, described: &Button) -> Retained<NSToolbarItem> {
        let &Button {
            id,
            symbol,
            name,
            action,
        } = described;
        let button = NSToolbarItem::initWithItemIdentifier(NSToolbarItem::alloc(self.mtm()), id);
        button.setImage(
            NSImage::imageWithSystemSymbolName_accessibilityDescription(symbol, Some(name))
                .as_deref(),
        );
        button.setLabel(name);
        button.setToolTip(Some(name));
        button.setBordered(true);
        // SAFETY: It answers to it, and lives as long as the window.
        unsafe {
            button.setTarget(Some(self));
            button.setAction(Some(action));
        }
        button
    }

    fn reading_picker(&self) -> Retained<NSToolbarItemGroup> {
        let names = READINGS.map(|reading| NSString::from_str(reading.name));
        let names = NSArray::from_retained_slice(&names);
        // SAFETY: It answers to it, and lives as long as the window.
        let picker = unsafe {
            NSToolbarItemGroup::groupWithItemIdentifier_titles_selectionMode_labels_target_action(
                reading_id(),
                &names,
                NSToolbarItemGroupSelectionMode::SelectOne,
                Some(&names),
                Some(self),
                Some(sel!(pickReading:)),
                self.mtm(),
            )
        };
        for (item, reading) in picker.subitems().iter().zip(READINGS) {
            item.setToolTip(Some(&NSString::from_str(reading.detail)));
        }
        picker.setLabel(ns_string!("Show as"));
        picker.setSelectedIndex(0);
        picker
    }
}

fn list_id() -> &'static NSToolbarItemIdentifier {
    ns_string!("list")
}

fn new_id() -> &'static NSToolbarItemIdentifier {
    ns_string!("new")
}

fn reading_id() -> &'static NSToolbarItemIdentifier {
    ns_string!("reading")
}

fn item_ids() -> Retained<NSArray<NSToolbarItemIdentifier>> {
    // SAFETY: A constant of AppKit.
    let space = unsafe { NSToolbarFlexibleSpaceItemIdentifier };
    NSArray::from_slice(&[list_id(), new_id(), space, reading_id()])
}
