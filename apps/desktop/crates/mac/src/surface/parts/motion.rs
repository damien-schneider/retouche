use std::ptr::NonNull;

use block2::RcBlock;
use objc2::Message;
use objc2::rc::Retained;
use objc2_app_kit::{NSAnimatablePropertyContainer, NSAnimationContext, NSWindow, NSWorkspace};
use objc2_core_foundation::CGFloat;
use objc2_foundation::NSTimer;
use objc2_quartz_core::CAMediaTimingFunction;

/// How long the bar takes to open into the transcript, and to close.
const OPENING_SECONDS: f64 = 0.38;
/// Short enough that nobody sees through the transcript as it grows.
const APPEARING_SECONDS: f64 = 0.12;
/// As often as the fastest screen of a Mac draws.
const SECONDS_BETWEEN_FRAMES: f64 = 1.0 / 120.0;
/// How long the bar takes to fit what it now shows.
const FITTING_SECONDS: f64 = 0.28;

#[derive(Clone, Copy, Debug)]
pub(in crate::surface) enum Motion {
    Opening,
    Appearing,
    Fitting,
}

impl Motion {
    fn seconds(self) -> f64 {
        if NSWorkspace::sharedWorkspace().accessibilityDisplayShouldReduceMotion() {
            return 0.0;
        }
        match self {
            Self::Opening => OPENING_SECONDS,
            Self::Appearing => APPEARING_SECONDS,
            Self::Fitting => FITTING_SECONDS,
        }
    }

    /// Moves what `change` changes, then calls `done`.
    pub(in crate::surface) fn animate(
        self,
        change: impl Fn() + 'static,
        done: impl Fn() + 'static,
    ) {
        let seconds = self.seconds();
        let changes = RcBlock::new(move |context: NonNull<NSAnimationContext>| {
            // SAFETY: AppKit passes a context that lives for the whole block.
            let context = unsafe { context.as_ref() };
            context.setDuration(seconds);
            context.setTimingFunction(Some(&leaving_fast_landing_softly()));
            context.setAllowsImplicitAnimation(true);
            change();
        });
        let completion = RcBlock::new(done);
        NSAnimationContext::runAnimationGroup_completionHandler(&changes, Some(&completion));
    }
}

/// macOS draws the shadow and the border of a window once, around what it held then. Until the timer
/// is stopped, they follow what moves in it.
pub(in crate::surface) fn keep_shadow_around(window: &NSWindow) -> Retained<NSTimer> {
    window.setHasShadow(true);
    let window = window.retain();
    let redraw = RcBlock::new(move |_: NonNull<NSTimer>| window.invalidateShadow());
    // SAFETY: The block runs on this thread, the only one that touches the window.
    unsafe {
        NSTimer::scheduledTimerWithTimeInterval_repeats_block(SECONDS_BETWEEN_FRAMES, true, &redraw)
    }
}

pub(in crate::surface) fn fade_in(window: &NSWindow) {
    window.orderFrontRegardless();
    appear(window, Motion::Fitting);
}

/// Its shadow comes with it.
pub(in crate::surface) fn appear(window: &NSWindow, motion: Motion) {
    let window = window.retain();
    motion.animate(move || window.animator().setAlphaValue(1.0), || {});
}

pub(in crate::surface) fn fade_out(window: &NSWindow) {
    let window = window.retain();
    let faded = window.clone();
    Motion::Fitting.animate(
        move || window.animator().setAlphaValue(0.0),
        move || {
            // Unless it was shown again meanwhile.
            if faded.alphaValue() == 0.0 {
                faded.orderOut(None);
            }
        },
    );
}

fn leaving_fast_landing_softly() -> Retained<CAMediaTimingFunction> {
    const FIRST: (CGFloat, CGFloat) = (0.32, 0.72);
    const SECOND: (CGFloat, CGFloat) = (0.0, 1.0);
    #[expect(clippy::cast_possible_truncation, reason = "these four numbers fit")]
    CAMediaTimingFunction::functionWithControlPoints(
        FIRST.0 as f32,
        FIRST.1 as f32,
        SECOND.0 as f32,
        SECOND.1 as f32,
    )
}
