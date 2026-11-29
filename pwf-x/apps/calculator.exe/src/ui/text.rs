//! The texts of the window. Most come from the web version
//! (`strings_data.rs`); the ones only the native window needs are here.

use calc::strings_data::TEXTS;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Lang {
    De,
    En,
}

impl Lang {
    pub fn code(self) -> &'static str {
        match self {
            Lang::De => "de",
            Lang::En => "en",
        }
    }
    pub fn index(self) -> usize {
        match self {
            Lang::De => 0,
            Lang::En => 1,
        }
    }
}

/// (key, German, English)
pub const NATIVE: &[(&str, &str, &str)] = &[
    ("nativeAbout", "Natives Programm in Rust, ohne HTML und ohne Webview. Es speichert nur Sprache, Theme und Modus und baut keine Verbindung auf.", "A native program in Rust, without HTML and without a web view. It stores only language, theme, and mode, and opens no connection."),
    ("nativeCredit", "Verhalten und Einheiten nach microsoft/calculator (MIT). Kein Microsoft-Produkt.", "Behavior and units after microsoft/calculator (MIT). Not a Microsoft product."),
    ("themeFull", "Formen übersetzt", "shapes translated"),
    ("themeColors", "nur Farben", "colors only"),
    ("themeNote", "Bei „nur Farben“ übernimmt das Programm die Farben des Themes, aber noch nicht seine Formen und Effekte.", "With \"colors only\" the program takes the theme's colors, but not yet its shapes and effects."),
    ("systemContrast", "Der Kontrastmodus von Windows ist an: Das Programm zeigt das Theme High Contrast. Deine Auswahl gilt wieder, sobald er aus ist.", "The high-contrast mode of Windows is on: the program shows the High Contrast theme. Your choice returns when it is off."),
    ("about", "Über", "About"),
    ("calendar", "Kalender öffnen", "Open calendar"),
    ("previousMonth", "Voriger Monat", "Previous month"),
    ("nextMonth", "Nächster Monat", "Next month"),
    ("dateFormat", "TT.MM.JJJJ", "MM/DD/YYYY"),
    ("nativeKeys", "Eingabe: Gleich · Esc: Alles löschen · Entf: Eingabe löschen · F9: Vorzeichen · R, Q, @: Kehrwert, Quadrat, Wurzel · Strg+M, P, Q, R, L: Speicher · Strg+H: Verlauf · Strg+C, V: Kopieren, Einfügen · Alt oder Strg + 1 bis 5: Modus", "Enter: equals · Esc: clear · Delete: clear entry · F9: sign · R, Q, @: reciprocal, square, root · Ctrl+M, P, Q, R, L: memory · Ctrl+H: history · Ctrl+C, V: copy, paste · Alt or Ctrl + 1 to 5: mode"),
];

pub fn lookup(lang: Lang, key: &str) -> &'static str {
    let found = TEXTS.iter().chain(NATIVE).find(|(k, _, _)| *k == key);
    match found {
        Some((_, de, en)) => {
            if lang == Lang::De {
                de
            } else {
                en
            }
        }
        None => "?",
    }
}

/// A text with "{name}" placeholders filled in.
pub fn fill(template: &str, values: &[(&str, &str)]) -> String {
    values.iter().fold(template.to_string(), |text, (name, value)| text.replace(&format!("{{{name}}}"), value))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_native_text_has_both_languages() {
        for (key, de, en) in NATIVE {
            assert!(!de.is_empty() && !en.is_empty(), "{key}");
            assert!(!TEXTS.iter().any(|(other, _, _)| other == key), "{key} is defined twice");
        }
    }
}
