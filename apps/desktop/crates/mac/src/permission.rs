use block2::RcBlock;
use objc2::runtime::Bool;
use objc2_app_kit::NSWorkspace;
use objc2_application_services::AXIsProcessTrusted;
use objc2_av_foundation::{AVAuthorizationStatus, AVCaptureDevice, AVMediaTypeAudio};
use objc2_core_graphics::CGPreflightScreenCaptureAccess;
use objc2_foundation::{NSString, NSURL};
use serde::{Deserialize, Serialize};
use specta::Type;

/// What macOS asks the person about before an app can hear and see.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum Permission {
    Accessibility,
    Screen,
    Microphone,
}

impl Permission {
    const ALL: [Self; 3] = [Self::Accessibility, Self::Screen, Self::Microphone];

    #[must_use]
    pub fn missing() -> Vec<Self> {
        Self::ALL
            .into_iter()
            .filter(|permission| !permission.is_granted())
            .collect()
    }

    #[must_use]
    pub fn is_granted(self) -> bool {
        match self {
            Self::Accessibility => can_read_other_apps(),
            Self::Screen => CGPreflightScreenCaptureAccess(),
            Self::Microphone => can_use_microphone(),
        }
    }

    /// Only the person can give it: macOS asks them for the microphone, and has a list in System
    /// Settings for the rest.
    ///
    /// It returns before they have answered: `is_granted` tells when they have.
    pub fn ask(self) {
        match self {
            Self::Accessibility => open_settings("Privacy_Accessibility"),
            Self::Screen => open_settings("Privacy_ScreenCapture"),
            Self::Microphone => ask_for_microphone(),
        }
    }

    /// Whether its list takes an app dropped on it. That works each time, when the question macOS
    /// can ask instead comes only once, and may leave the app out of the list.
    #[must_use]
    pub const fn is_given_by_drop(self) -> bool {
        matches!(self, Self::Accessibility | Self::Screen)
    }
}

fn can_read_other_apps() -> bool {
    // SAFETY: It only reads the rights of this process.
    unsafe { AXIsProcessTrusted() }
}

fn can_use_microphone() -> bool {
    // SAFETY: The constant is set for as long as the framework is loaded, and it asks nobody.
    let status = unsafe {
        AVMediaTypeAudio.map(|audio| AVCaptureDevice::authorizationStatusForMediaType(audio))
    };
    status == Some(AVAuthorizationStatus::Authorized)
}

fn ask_for_microphone() {
    let answered = RcBlock::new(|is_granted: Bool| {
        if !is_granted.as_bool() {
            open_settings("Privacy_Microphone");
        }
    });
    // SAFETY: The block captures nothing, so any thread can call it.
    unsafe {
        if let Some(audio) = AVMediaTypeAudio {
            AVCaptureDevice::requestAccessForMediaType_completionHandler(audio, &answered);
        }
    }
}

fn open_settings(list: &str) {
    let address = format!("x-apple.systempreferences:com.apple.preference.security?{list}");
    if let Some(address) = NSURL::URLWithString(&NSString::from_str(&address)) {
        NSWorkspace::sharedWorkspace().openURL(&address);
    }
}
