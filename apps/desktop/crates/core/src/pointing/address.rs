use url::Url;

const OWN_HOSTS: [&str; 3] = ["127.0.0.1", "[::1]", "localhost"];

/// The address of a page, as a recording keeps it: never with a user nor a password.
///
/// A query or a hash says which tab or item a page of this computer shows. Elsewhere it can carry a
/// token, an email address or a search, so it goes.
#[must_use]
pub fn kept_address(url: &Url) -> Option<String> {
    let mut kept = url.clone();
    if !kept.username().is_empty() || kept.password().is_some() {
        kept.set_username("").ok()?;
        kept.set_password(None).ok()?;
    }
    if !is_on_this_computer(url) {
        kept.set_query(None);
        kept.set_fragment(None);
    }
    Some(kept.into())
}

/// What a link, an image or a file on screen leads to. A picture written whole in its address, a
/// script or an email address is no place an agent can go to.
pub(super) fn kept_target(url: &Url) -> Option<String> {
    match url.scheme() {
        "file" => Some(url.to_file_path().ok()?.to_string_lossy().into_owned()),
        "http" | "https" => kept_address(url),
        _ => None,
    }
}

/// The port of the server on this computer behind the page. A name like `shop.localhost` often goes
/// through a proxy, which says nothing about the page, so it has none.
pub(super) fn local_port(url: &Url) -> Option<u16> {
    let is_own = url.host_str().is_some_and(|host| OWN_HOSTS.contains(&host));
    is_own.then(|| url.port_or_known_default()).flatten()
}

fn is_on_this_computer(url: &Url) -> bool {
    local_port(url).is_some()
        || url.scheme() == "file"
        || url
            .host_str()
            .is_some_and(|host| host.ends_with(".localhost"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn knows_the_port_of_a_page_served_here_and_of_no_other() {
        for (address, port) in [
            ("http://localhost:3000/settings", Some(3000)),
            ("https://127.0.0.1/", Some(443)),
            ("http://[::1]/", Some(80)),
            ("http://shop.localhost:3000/", None),
            ("https://shop.test/", None),
        ] {
            let url = Url::parse(address).unwrap();
            assert_eq!(local_port(&url), port, "{address}");
        }
    }
}
