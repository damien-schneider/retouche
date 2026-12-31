//! Tells, once, what Retouche would record now: counts and roles only, never what the screen says.
//! It opens no microphone, and asks for no permission.

fn main() {
    #[cfg(target_os = "macos")]
    mac::tell();
}

#[cfg(target_os = "macos")]
#[expect(clippy::print_stdout, reason = "it is what this example is for")]
mod mac {
    use std::thread;

    use dispatch2::run_on_main;
    use objc2_app_kit::NSApplication;
    use objc2_foundation::{NSDate, NSRunLoop};
    use retouche_core::geometry::Rect;
    use retouche_core::selecting::SelectedText;
    use retouche_core::senses::Senses;
    use retouche_mac::{MacSenses, Permission};

    #[expect(
        clippy::redundant_pub_crate,
        reason = "rustc refuses the `pub` that clippy asks for"
    )]
    pub(super) fn tell() {
        // Without it, ScreenCaptureKit finds no connection to the screen.
        run_on_main(|main_thread| {
            NSApplication::sharedApplication(main_thread);
        });
        let looking = thread::spawn(look);
        while !looking.is_finished() {
            // The senses ask some of what they know on the main thread, which has to answer.
            NSRunLoop::mainRunLoop().runUntilDate(&NSDate::dateWithTimeIntervalSinceNow(0.05));
        }
    }

    fn look() {
        for permission in [
            Permission::Accessibility,
            Permission::Screen,
            Permission::Microphone,
        ] {
            println!("{permission:?} granted: {}", permission.is_granted());
        }
        let senses = MacSenses::new();
        tell_in_front(&senses);
        tell_under_pointer(&senses);
    }

    fn tell_in_front(senses: &MacSenses) {
        let Some(front) = senses.in_front() else {
            println!("in front: nothing");
            return;
        };
        let selected = match front.selected {
            SelectedText::Text(text) => format!("{} characters", text.chars().count()),
            SelectedText::Nothing => "nothing".to_owned(),
            SelectedText::Hidden => "hidden".to_owned(),
        };
        println!("new copy: {}", senses.has_new_copy());
        println!(
            "in front: an app, window titled: {}, page: {}, selected: {selected}",
            front.place.window.is_some(),
            front.place.page.is_some(),
        );
    }

    fn tell_under_pointer(senses: &MacSenses) {
        let Some(sighting) = senses.under_pointer() else {
            println!("under the pointer: nothing");
            return;
        };
        println!(
            "under the pointer: \"{}\" inside {} elements, page: {}, labeled: {}",
            sighting.element.role,
            sighting.inside.len(),
            sighting.place.page.is_some(),
            !sighting.element.label.is_empty(),
        );
        println!(
            "its states: {:?}, leads somewhere: {}",
            sighting.element.states,
            sighting.element.address.is_some(),
        );
        let element = sighting.outline().map(|outline| outline.frame);
        tell_pictures(senses, sighting.window_frame, element);
    }

    fn tell_pictures(senses: &MacSenses, window: Rect, element: Option<Rect>) {
        let Some(pictures) = senses.pictures(window, element) else {
            println!("pictures: none");
            return;
        };
        println!(
            "pictures: window {} bytes, display {} bytes",
            pictures.window.len(),
            pictures.screen.map_or(0, |screen| screen.len()),
        );
        println!("colors of the element: {:?}", pictures.colors);
        let after = senses.window_picture(window);
        println!(
            "after a click: {} bytes",
            after.map_or(0, |after| after.len())
        );
    }
}
