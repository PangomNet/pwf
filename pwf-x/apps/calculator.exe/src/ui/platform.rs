//! Everything that differs between operating systems, in one place: where the
//! settings live, the language and contrast mode of the system, and the fonts.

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

/// The high-contrast mode of Windows: `Some(true)` with a dark window,
/// `Some(false)` with a light one, `None` while it is off or unknown. It only
/// reads; other systems are not asked yet.
pub fn high_contrast() -> Option<bool> {
    contrast_settings().and_then(|(flags, window)| contrast_scheme(flags, window))
}

/// From the flags of HIGHCONTRAST and the window color (0x00BBGGRR).
fn contrast_scheme(flags: u32, window: u32) -> Option<bool> {
    const ON: u32 = 1;
    let part = |shift: u32| (window >> shift) & 0xff;
    let brightness = 299 * part(0) + 587 * part(8) + 114 * part(16);
    (flags & ON != 0).then_some(brightness < 128_000)
}

#[cfg(windows)]
fn contrast_settings() -> Option<(u32, u32)> {
    #[repr(C)]
    struct HighContrast {
        size: u32,
        flags: u32,
        scheme: *mut u16,
    }
    #[link(name = "user32")]
    extern "system" {
        fn SystemParametersInfoW(action: u32, size: u32, data: *mut std::ffi::c_void, update: u32) -> i32;
        fn GetSysColor(index: i32) -> u32;
    }
    const GET_HIGH_CONTRAST: u32 = 0x0042;
    const WINDOW_COLOR: i32 = 5;
    let size = std::mem::size_of::<HighContrast>() as u32;
    let mut data = HighContrast { size, flags: 0, scheme: std::ptr::null_mut() };
    // SAFETY: the structure has the documented layout and its own size.
    let read = unsafe { SystemParametersInfoW(GET_HIGH_CONTRAST, size, (&mut data as *mut HighContrast).cast(), 0) };
    // SAFETY: reading a system color has no preconditions.
    (read != 0).then(|| (data.flags, unsafe { GetSysColor(WINDOW_COLOR) }))
}

#[cfg(not(windows))]
fn contrast_settings() -> Option<(u32, u32)> {
    None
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_contrast_mode_follows_the_flag_and_the_window_color() {
        assert_eq!(contrast_scheme(0, 0x000000), None);
        assert_eq!(contrast_scheme(1, 0x000000), Some(true));
        assert_eq!(contrast_scheme(1, 0xffffff), Some(false));
        assert_eq!(contrast_scheme(0x7f, 0x202020), Some(true));
    }

    /// Only reads; whatever the computer is set to, Windows must answer.
    #[cfg(windows)]
    #[test]
    fn windows_answers_the_contrast_question() {
        assert!(contrast_settings().is_some());
    }
}
