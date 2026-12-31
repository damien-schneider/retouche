import { convertFileSrc } from "@tauri-apps/api/core";

/** As `answer_picture` in crates/app/src/images.rs reads it. Whole without `pixels`. */
export function pictureAddress(
  recording: string,
  name: string,
  pixels?: number
): string {
  const address = convertFileSrc(`${recording}/${name}`, "picture");
  return pixels === undefined ? address : `${address}?pixels=${pixels}`;
}
