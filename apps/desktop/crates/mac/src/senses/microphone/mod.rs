mod cutter;
mod engine;
mod track;

use std::ptr::NonNull;
use std::sync::mpsc::{self, Receiver, Sender, SyncSender};
use std::thread;

use block2::RcBlock;
use objc2::rc::{Retained, autoreleasepool};
use objc2::runtime::{NSObjectProtocol, ProtocolObject};
use objc2_avf_audio::AVAudioEngineConfigurationChangeNotification;
use objc2_foundation::{NSNotification, NSNotificationCenter};
use retouche_core::senses::MicrophoneMissing;

use engine::Engine;
use track::{Pieces, Track};

/// The Mac's microphone, without what its own speakers play: an agent talking back in a call is
/// not the person. It closes when it is dropped.
pub(super) struct Microphone {
    orders: Sender<Order>,
    track: Track,
}

#[derive(PartialEq)]
enum Order {
    ListenAgain,
    Close,
}

impl Microphone {
    /// The engine lives on a thread of its own: starting one again takes a while, and headphones
    /// can be put on at any time.
    pub(super) fn open(pieces: Pieces) -> Result<Self, MicrophoneMissing> {
        let track = Track::new(pieces);
        let (orders, ordered) = mpsc::channel();
        let (tell_opened, opened) = mpsc::sync_channel(1);
        let microphone = Self {
            orders: orders.clone(),
            track: track.clone(),
        };
        thread::Builder::new()
            .name("microphone".to_owned())
            .spawn(move || {
                let changes = DeviceChanges::telling(orders);
                keep_listening(&track, &ordered, &tell_opened);
                drop(changes);
            })
            .map_err(|_| MicrophoneMissing)?;
        opened.recv().map_err(|_| MicrophoneMissing)??;
        Ok(microphone)
    }
}

impl Drop for Microphone {
    fn drop(&mut self) {
        self.track.close();
        // The thread is gone when the microphone was lost.
        let _ = self.orders.send(Order::Close);
    }
}

fn keep_listening(
    track: &Track,
    orders: &Receiver<Order>,
    opened: &SyncSender<Result<(), MicrophoneMissing>>,
) {
    let started = autoreleasepool(|_| Engine::listening_into(track));
    let mut engine = match started {
        Ok(engine) => engine,
        Err(missing) => {
            let _ = opened.send(Err(missing));
            return;
        }
    };
    track.start();
    let _ = opened.send(Ok(()));
    while orders.recv() == Ok(Order::ListenAgain) {
        if engine.is_running() {
            continue;
        }
        drop(engine);
        track.expect_gap();
        match autoreleasepool(|_| Engine::listening_into(track)) {
            Ok(next) => engine = next,
            Err(missing) => {
                track.lose(missing);
                return;
            }
        }
    }
}

/// Headphones put on, or a call that starts: the engine stops, and its input can have another
/// format.
struct DeviceChanges(Retained<ProtocolObject<dyn NSObjectProtocol>>);

impl DeviceChanges {
    fn telling(orders: Sender<Order>) -> Self {
        let changed = RcBlock::new(move |_: NonNull<NSNotification>| {
            // Too late for a microphone being closed.
            let _ = orders.send(Order::ListenAgain);
        });
        // SAFETY: The block only sends, which any thread can do.
        Self(unsafe {
            NSNotificationCenter::defaultCenter().addObserverForName_object_queue_usingBlock(
                Some(AVAudioEngineConfigurationChangeNotification),
                None,
                None,
                &changed,
            )
        })
    }
}

impl Drop for DeviceChanges {
    fn drop(&mut self) {
        // SAFETY: It is what the center gave for the observer.
        unsafe { NSNotificationCenter::defaultCenter().removeObserver((*self.0).as_ref()) };
    }
}
