use std::sync::{Arc, Mutex};

use super::fake_mistral::answer_with;
use crate::speech::SpokenLanguages;
use crate::speech::voxtral::{KeyStore, Mistral, MistralKeyProblem, NotStored};

/// Keeps the key of a test out of the system's own store.
#[derive(Clone, Debug, Default)]
struct KeyInMemory(Arc<Mutex<Option<String>>>);

impl KeyInMemory {
    fn saved(&self) -> Option<String> {
        self.0.lock().unwrap().clone()
    }
}

impl KeyStore for KeyInMemory {
    fn is_saved(&self) -> bool {
        self.saved().is_some()
    }

    fn read(&self) -> Result<String, NotStored> {
        self.saved().ok_or_else(|| keyring::Error::NoEntry.into())
    }

    fn save(&self, key: &str) -> Result<(), NotStored> {
        *self.0.lock().unwrap() = Some(key.to_owned());
        Ok(())
    }

    fn forget(&self) -> Result<(), NotStored> {
        *self.0.lock().unwrap() = None;
        Ok(())
    }
}

#[tokio::test]
async fn an_accepted_key_is_kept_replaced_and_forgotten() {
    let store = KeyInMemory::default();
    let mistral = Mistral::at(&answer_with("200 OK").await, store.clone());
    assert!(!mistral.has_key());

    assert_eq!(mistral.save_key(" first \n").await, Ok(()));
    assert_eq!(store.saved().unwrap(), "first");
    assert_eq!(mistral.save_key("second").await, Ok(()));
    assert_eq!(store.saved().unwrap(), "second");
    assert!(mistral.has_key());

    mistral.forget_key().unwrap();
    assert!(!mistral.has_key());
    assert!(mistral.server(&SpokenLanguages::default()).await.is_err());
}

#[tokio::test]
async fn a_key_mistral_refuses_is_not_kept() {
    let store = KeyInMemory::default();
    let mistral = Mistral::at(&answer_with("401 Unauthorized").await, store.clone());
    let refused = Err(MistralKeyProblem::Refused);
    assert_eq!(mistral.save_key("wrong").await, refused);
    assert_eq!(mistral.save_key("  ").await, refused);
    assert_eq!(mistral.save_key("two words").await, refused);
    assert_eq!(store.saved(), None);
}

#[tokio::test]
async fn a_key_that_can_not_be_checked_is_not_kept() {
    let store = KeyInMemory::default();
    let mistral = Mistral::at(&answer_with("503 Service Unavailable").await, store.clone());
    let unreachable = Err(MistralKeyProblem::Unreachable);
    assert_eq!(mistral.save_key("a-key").await, unreachable);
    assert_eq!(store.saved(), None);
}
