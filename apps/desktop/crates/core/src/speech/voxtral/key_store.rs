use std::fmt;

const SERVICE: &str = "dev.retouche.mac";
const ACCOUNT: &str = "mistral";

/// Where a secret of the person is kept from one launch to the next. A trait so that no test
/// touches the real one. Everything here may block: the system can ask the person first.
pub trait KeyStore: fmt::Debug + Send + Sync + 'static {
    /// Never makes macOS ask for the permission to read it.
    fn is_saved(&self) -> bool;
    fn read(&self) -> Result<String, NotStored>;
    fn save(&self, key: &str) -> Result<(), NotStored>;
    fn forget(&self) -> Result<(), NotStored>;
}

/// The Keychain of macOS, the Credential Manager of Windows, the Secret Service of Linux.
#[derive(Clone, Copy, Debug)]
pub struct SystemKeyStore;

#[derive(Debug, thiserror::Error)]
#[error(transparent)]
pub struct NotStored(#[from] keyring::Error);

impl KeyStore for SystemKeyStore {
    #[cfg(target_os = "macos")]
    fn is_saved(&self) -> bool {
        // What was found is not read. It takes an entry for `keyring` to open its store.
        let of_mistral = [("service", SERVICE), ("user", ACCOUNT)].into();
        entry()
            .and_then(|_| Ok(keyring_core::Entry::search(&of_mistral)?))
            .is_ok_and(|found| !found.is_empty())
    }

    /// The other systems never ask to read it.
    #[cfg(not(target_os = "macos"))]
    fn is_saved(&self) -> bool {
        self.read().is_ok()
    }

    fn read(&self) -> Result<String, NotStored> {
        Ok(entry()?.get_password()?)
    }

    fn save(&self, key: &str) -> Result<(), NotStored> {
        Ok(entry()?.set_password(key)?)
    }

    fn forget(&self) -> Result<(), NotStored> {
        match entry()?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(error) => Err(error.into()),
        }
    }
}

fn entry() -> Result<keyring::Entry, NotStored> {
    Ok(keyring::Entry::new(SERVICE, ACCOUNT)?)
}
