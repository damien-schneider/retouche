use std::collections::HashMap;

const MAX_COLORS: usize = 3;
/// Thin text covers little of a button. Below that, it is the blur around its letters.
const COVERS_FROM: f64 = 0.02;
/// The blend between two colors has many shades: only the most common ones can lead a group.
const MAX_SHADES: usize = 64;
/// How far apart, on each channel, two shades still look like one color.
const LOOKS_SAME_WITHIN: u8 = 12;

/// The colors someone sees in `pixels`, each red, green and blue. The one that covers most is first.
#[must_use]
pub fn main_colors(pixels: impl IntoIterator<Item = [u8; 3]>) -> Vec<String> {
    let mut counts: HashMap<[u8; 3], u32> = HashMap::new();
    for pixel in pixels {
        *counts.entry(pixel).or_default() += 1;
    }
    let all: u32 = counts.values().sum();
    let mut shades: Vec<_> = counts.into_iter().collect();
    // By color too: a map has no order, and two shades can cover as much.
    shades.sort_unstable_by_key(|(color, count)| (std::cmp::Reverse(*count), *color));
    shades.truncate(MAX_SHADES);

    let mut groups: Vec<([u8; 3], u32)> = Vec::new();
    for (color, count) in shades {
        match groups.iter_mut().find(|(lead, _)| look_same(*lead, color)) {
            Some((_, covered)) => *covered += count,
            None => groups.push((color, count)),
        }
    }
    groups.retain(|(_, count)| f64::from(*count) >= f64::from(all) * COVERS_FROM);
    groups.sort_by_key(|(_, count)| std::cmp::Reverse(*count));
    groups.truncate(MAX_COLORS);
    groups
        .into_iter()
        .map(|([red, green, blue], _)| format!("#{red:02x}{green:02x}{blue:02x}"))
        .collect()
}

fn look_same(one: [u8; 3], other: [u8; 3]) -> bool {
    one.into_iter()
        .zip(other)
        .all(|(one, other)| one.abs_diff(other) <= LOOKS_SAME_WITHIN)
}

#[cfg(test)]
mod tests {
    use super::*;

    const ORANGE: [u8; 3] = [255, 105, 0];
    const WHITE: [u8; 3] = [255, 255, 255];

    fn painted(parts: &[([u8; 3], usize)]) -> Vec<String> {
        let pixels = parts.iter().flat_map(|(color, count)| vec![*color; *count]);
        main_colors(pixels)
    }

    #[test]
    fn a_button_has_the_color_of_its_background_then_that_of_its_text() {
        // What is between them is the blur around the letters.
        let blur = ([255, 180, 128], 1);
        let colors = painted(&[(WHITE, 6), blur, (ORANGE, 93)]);
        assert_eq!(colors, ["#ff6900", "#ffffff"]);
    }

    #[test]
    fn shades_too_close_to_tell_apart_are_one_color() {
        let colors = painted(&[(ORANGE, 60), ([250, 100, 4], 40)]);
        assert_eq!(colors, ["#ff6900"]);
    }

    #[test]
    fn nothing_has_no_color() {
        assert_eq!(painted(&[]), [""; 0]);
    }
}
