//! What a recording is, whatever the system: what is pointed at, clicked and said, written as it
//! comes. What only a system can do comes in through [`senses::Senses`] and
//! [`speech::SystemSpeech`].
#![forbid(unsafe_code)]

pub mod captions;
pub mod folders;
pub mod geometry;
pub mod pictures;
pub mod pointing;
pub mod recorder;
pub mod recording;
pub mod selecting;
pub mod senses;
pub mod speech;
