//! Writes the types the pages are checked against.

use std::error::Error;

use specta_typescript::Typescript;

fn main() -> Result<(), Box<dyn Error>> {
    let types = concat!(env!("CARGO_MANIFEST_DIR"), "/../../src/app/contract.gen.ts");
    retouche_desktop::contract().export(Typescript::default(), types)?;
    Ok(())
}
