//! Everything that differs between operating systems, in one place: where the
//! settings live, the language of the system, and the fonts.

use eframe::egui::{FontData, FontDefinitions, FontFamily};
use std::path::PathBuf;
use std::sync::Arc;

/// The language and region of the user, such as "de-DE".
pub fn locale() -> String {
    #[cfg(windows)]
    {
        #[link(name = "kernel32")]
        extern "system" {
            fn GetUserDefaultLocaleName(name: *mut u16, size: i32) -> i32;
        }
        let mut buffer = [0u16; 85];
        // SAFETY: the buffer has the documented maximum length of a locale name.
        let length = unsafe { GetUserDefaultLocaleName(buffer.as_mut_ptr(), buffer.len() as i32) };
        if length > 1 {
            return String::from_utf16_lossy(&buffer[..length as usize - 1]);
        }
    }
    std::env::var("LC_ALL")
        .or_else(|_| std::env::var("LANG"))
        .unwrap_or_default()
        .split('.')
        .next()
        .unwrap_or_default()
        .replace('_', "-")
}

fn settings_file() -> Option<PathBuf> {
    let base = if cfg!(windows) {
        std::env::var_os("APPDATA").map(PathBuf::from)
    } else {
        std::env::var_os("XDG_CONFIG_HOME")
            .map(PathBuf::from)
            .or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".config")))
    };
    base.map(|b| b.join("PWF Calculator").join("settings.txt"))
}

/// The stored choices, one "key=value" per line. Nothing else is ever stored.
pub fn load_settings() -> Vec<(String, String)> {
    let Some(text) = settings_file().and_then(|f| std::fs::read_to_string(f).ok()) else { return Vec::new() };
    text.lines().filter_map(|line| line.split_once('=')).map(|(k, v)| (k.to_string(), v.to_string())).collect()
}

pub fn save_settings(entries: &[(&str, String)]) {
    let Some(file) = settings_file() else { return };
    if let Some(folder) = file.parent() {
        let _ = std::fs::create_dir_all(folder);
    }
    let text: String = entries.iter().map(|(k, v)| format!("{k}={v}\n")).collect();
    // A failed write only means the choices last for this run.
    let _ = std::fs::write(file, text);
}

fn system_font(name: &str) -> Option<Vec<u8>> {
    let folder = if cfg!(windows) {
        PathBuf::from(std::env::var_os("WINDIR")?).join("Fonts")
    } else {
        return None;
    };
    std::fs::read(folder.join(name)).ok()
}

pub const REGULAR: &str = "pwf-regular";
pub const BOLD: &str = "pwf-bold";

/// Fonts of the system where they exist, with the bundled ones behind them.
/// Nothing of the system fonts is distributed with the program.
pub fn fonts(theme: &str) -> FontDefinitions {
    let mut fonts = FontDefinitions::default();
    let (regular, bold): (&[&str], &[&str]) = match theme {
        "chunky-90s" => (&["micross.ttf", "tahoma.ttf"], &["tahomabd.ttf", "micross.ttf"]),
        "experience" => (&["tahoma.ttf", "segoeui.ttf"], &["tahomabd.ttf", "segoeuib.ttf"]),
        _ => (&["segoeui.ttf"], &["segoeuib.ttf", "seguisb.ttf"]),
    };
    let fallback = fonts.families.get(&FontFamily::Proportional).cloned().unwrap_or_default();
    for (family, files) in [(REGULAR, regular), (BOLD, bold)] {
        let mut chain = Vec::new();
        if let Some(data) = files.iter().find_map(|f| system_font(f)) {
            fonts.font_data.insert(family.to_string(), Arc::new(FontData::from_owned(data)));
            chain.push(family.to_string());
        }
        // Signs a system font lacks come from Segoe UI Symbol, then the bundled fonts.
        if let Some(data) = system_font("seguisym.ttf") {
            fonts.font_data.entry("pwf-symbols".into()).or_insert_with(|| Arc::new(FontData::from_owned(data)));
            chain.push("pwf-symbols".into());
        }
        chain.extend(fallback.iter().cloned());
        fonts.families.insert(FontFamily::Name(family.into()), chain);
    }
    let proportional = fonts.families[&FontFamily::Name(REGULAR.into())].clone();
    fonts.families.insert(FontFamily::Proportional, proportional);
    fonts
}
