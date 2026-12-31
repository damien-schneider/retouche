/// Password managers, by the start of their id: their helpers and versions share it.
const APPS: [&str; 15] = [
    "com.1password.",
    "com.agilebits.onepassword",
    "com.apple.keychainaccess",
    "com.apple.passwords",
    "com.bitwarden.",
    "com.dashlane.",
    "com.keepersecurity.",
    "com.lastpass.",
    "com.markmcguill.strongbox",
    "com.nordsec.nordpass",
    "com.sibersystems.roboform",
    "in.sinew.enpass",
    "me.proton.pass.",
    "org.keepassx.",
    "org.keepassxc.",
];

/// An app a recording never looks at: nothing of it is pointed at, selected nor pictured.
#[must_use]
pub fn keeps_secrets(app_id: &str) -> bool {
    let id = app_id.to_ascii_lowercase();
    APPS.iter().any(|app| id.starts_with(app))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn password_managers_are_known_whatever_the_case_of_their_id() {
        for id in [
            "com.1password.1password",
            "com.agilebits.onepassword7",
            "com.apple.Passwords",
            "com.apple.keychainaccess",
            "org.keepassxc.keepassxc",
        ] {
            assert!(keeps_secrets(id), "{id}");
        }
        for id in ["com.apple.finder", "dev.zed.Zed", "company.thebrowser.dia"] {
            assert!(!keeps_secrets(id), "{id}");
        }
    }
}
