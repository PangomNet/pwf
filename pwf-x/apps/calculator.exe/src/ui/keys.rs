//! The keyboard, as in `keys.js`: the layout follows the Windows calculator.
//! In a window of its own, Ctrl+R and Ctrl+L belong to the memory.

use eframe::egui::{Key, Modifiers};

/// A typed character. AltGr combinations, such as "@" on German keyboards,
/// arrive here as text.
pub fn from_text(character: char, mode: &str) -> Option<String> {
    if character.is_ascii_digit() {
        return Some(format!("digit:{character}"));
    }
    let scientific = match character {
        's' => "sin",
        'o' => "cos",
        't' => "tan",
        'S' => "asin",
        'O' => "acos",
        'T' => "atan",
        '!' => "factorial",
        '^' | 'y' => "power",
        'Y' => "yroot",
        '(' => "openParenthesis",
        ')' => "closeParenthesis",
        'p' => "pi",
        'l' => "log",
        'n' => "ln",
        'N' => "powe",
        'x' => "exponentEntry",
        'd' | '%' => "mod",
        'v' => "fe",
        '|' => "abs",
        '#' => "cube",
        '[' => "floor",
        ']' => "ceil",
        _ => "",
    };
    if mode == "scientific" && !scientific.is_empty() {
        return Some(scientific.into());
    }
    if mode == "programmer" {
        if character.is_ascii_hexdigit() {
            return Some(format!("digit:{}", character.to_ascii_uppercase()));
        }
        let special = match character {
            '&' => "and",
            '|' => "or",
            '^' => "xor",
            '~' => "not",
            '<' => "shiftLeft",
            '>' => "shiftRight",
            '%' => "mod",
            '(' => "openParenthesis",
            ')' => "closeParenthesis",
            'r' | 'R' | 'q' | 'Q' | '@' | ',' | '.' => return None,
            _ => "",
        };
        if !special.is_empty() {
            return Some(special.into());
        }
    }
    let plain = match character {
        '=' => "equals",
        '+' => "plus",
        '-' => "minus",
        '*' => "multiply",
        '/' => "divide",
        '%' => "percent",
        'r' | 'R' => "reciprocal",
        'q' | 'Q' => "square",
        '@' => "sqrt",
        ',' | '.' => "decimal",
        _ => return None,
    };
    Some(plain.into())
}

fn mode_shortcut(key: Key) -> Option<&'static str> {
    Some(match key {
        Key::Num1 => "mode:standard",
        Key::Num2 => "mode:scientific",
        Key::Num3 => "mode:graphing",
        Key::Num4 => "mode:programmer",
        Key::Num5 => "mode:date",
        _ => return None,
    })
}

/// Keys without a character, and combinations with Ctrl or Alt.
pub fn from_key(key: Key, modifiers: Modifiers, mode: &str) -> Option<&'static str> {
    // AltGr reports Control and Alt; its characters come as text.
    if modifiers.alt {
        if modifiers.ctrl || modifiers.shift {
            return None;
        }
        // Alt and a digit switch the mode, as in the Windows calculator.
        return mode_shortcut(key);
    }
    if modifiers.ctrl || modifiers.command {
        if modifiers.shift {
            return (key == Key::D).then_some("historyClear");
        }
        return Some(match key {
            Key::M => "memoryStore",
            Key::P => "memoryAdd",
            Key::Q => "memorySubtract",
            Key::R => "memoryRecall",
            Key::L => "memoryClear",
            Key::H => "history",
            _ => return mode_shortcut(key),
        });
    }
    let programmer = mode == "programmer";
    let scientific = mode == "scientific";
    Some(match key {
        Key::Enter => "equals",
        Key::Escape => "clear",
        Key::Backspace => "backspace",
        Key::Delete => "clearEntry",
        Key::F9 => "negate",
        Key::F2 if programmer => "wordDword",
        Key::F3 if programmer => "wordWord",
        Key::F4 if programmer => "wordByte",
        Key::F12 if programmer => "wordQword",
        Key::F5 if programmer => "baseHex",
        Key::F6 if programmer => "baseDec",
        Key::F7 if programmer => "baseOct",
        Key::F8 if programmer => "baseBin",
        Key::F3 if scientific => "angleDeg",
        Key::F4 if scientific => "angleRad",
        Key::F5 if scientific => "angleGrad",
        _ => return None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_layout_follows_the_web_version() {
        assert_eq!(from_text('7', "standard").as_deref(), Some("digit:7"));
        assert_eq!(from_text('s', "scientific").as_deref(), Some("sin"));
        assert_eq!(from_text('s', "standard"), None);
        assert_eq!(from_text('d', "programmer").as_deref(), Some("digit:D"));
        assert_eq!(from_text('r', "programmer"), None);
        assert_eq!(from_text('%', "standard").as_deref(), Some("percent"));
        assert_eq!(from_key(Key::Enter, Modifiers::NONE, "standard"), Some("equals"));
        assert_eq!(from_key(Key::M, Modifiers::CTRL, "standard"), Some("memoryStore"));
        assert_eq!(from_key(Key::C, Modifiers::CTRL, "standard"), None);
        assert_eq!(from_key(Key::F5, Modifiers::NONE, "programmer"), Some("baseHex"));
        assert_eq!(from_key(Key::F5, Modifiers::NONE, "standard"), None);
    }
}
