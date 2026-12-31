//! Voxtral, the transcriber of Mistral, on its servers or on this computer.

mod key_store;
mod listener;
mod local;
mod mistral;
mod server;
mod session;
mod spoken_text;
#[cfg(test)]
mod tests;

pub use key_store::{KeyStore, NotStored, SystemKeyStore};
pub use listener::VoxtralListener;
pub use local::{LocalVoxtral, LocalVoxtralStopped, RunningVoxtral};
pub use mistral::{Mistral, MistralKeyProblem, MistralKeyUnreadable};
pub use server::VoxtralServer;
