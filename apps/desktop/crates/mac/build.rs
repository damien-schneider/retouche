//! Builds `swift/`, the one part of the system that only Swift can reach, into a static library.
use std::error::Error;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::{env, fs, io};

const LIBRARY: &str = "retouche_speech";
/// Where Apple's `SpeechAnalyzer` begins.
const MACOS: &str = "26.0";

fn main() -> Result<(), Box<dyn Error>> {
    if env::var("CARGO_CFG_TARGET_OS")? != "macos" {
        return Ok(());
    }
    let library = Path::new(&env::var("OUT_DIR")?).join(format!("lib{LIBRARY}.a"));
    let sdk = sdk_path()?;
    build_library(&library, &sdk)?;
    tell_cargo(&library, &sdk);
    Ok(())
}

fn sdk_path() -> Result<PathBuf, Box<dyn Error>> {
    let found = Command::new("xcrun")
        .args(["--sdk", "macosx", "--show-sdk-path"])
        .output()?;
    if !found.status.success() {
        return Err("Xcode has no macOS SDK".into());
    }
    Ok(String::from_utf8(found.stdout)?.trim_end().into())
}

fn build_library(library: &Path, sdk: &Path) -> Result<(), Box<dyn Error>> {
    let built = Command::new("xcrun")
        .args(["--sdk", "macosx", "swiftc", "-swift-version", "6"])
        .args(["-parse-as-library", "-O", "-whole-module-optimization"])
        .args(["-emit-library", "-static", "-module-name", "RetoucheSpeech"])
        .args(["-target", &target()?, "-sdk"])
        .arg(sdk)
        .arg("-o")
        .arg(library)
        .args(sources()?)
        .status()?;
    if !built.success() {
        return Err("swift/ does not build".into());
    }
    Ok(())
}

fn target() -> Result<String, env::VarError> {
    let arch = env::var("CARGO_CFG_TARGET_ARCH")?;
    let arch = if arch == "aarch64" { "arm64" } else { &arch };
    Ok(format!("{arch}-apple-macosx{MACOS}"))
}

fn sources() -> io::Result<Vec<PathBuf>> {
    fs::read_dir("swift")?
        .map(|file| Ok(file?.path()))
        .collect()
}

fn tell_cargo(library: &Path, sdk: &Path) {
    println!("cargo:rerun-if-changed=swift");
    println!("cargo:rerun-if-env-changed=DEVELOPER_DIR");
    println!("cargo:rustc-link-lib=static={LIBRARY}");
    if let Some(folder) = library.parent() {
        println!("cargo:rustc-link-search=native={}", folder.display());
    }
    // The library names the ones it needs itself: these are where they are.
    println!(
        "cargo:rustc-link-search=native={}",
        sdk.join("usr/lib/swift").display()
    );
}
