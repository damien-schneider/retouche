import { join } from "node:path";

/** The name Tauri gives it, from `productName`. */
export const APP_FILE = "Retouche Desktop.app";

export const BUILT_APP = join(
  import.meta.dirname,
  "../target/release/bundle/macos",
  APP_FILE
);
