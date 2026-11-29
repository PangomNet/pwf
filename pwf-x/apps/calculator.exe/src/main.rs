//! The PWF Calculator as a native program: PWF design, drawn by Rust code,
//! without HTML or a web view.

// No console window next to the calculator.
#![cfg_attr(windows, windows_subsystem = "windows")]

mod ui;

use eframe::egui;
use ui::app::{App, Options};

const HELP: &str = "PWF-Calculator [--mode standard|scientific|graphing|programmer|date|convert-length|…]
  [--theme ID] [--variant ID] [--scheme auto|light|dark] [--lang de|en] [--size WIDTHxHEIGHT]
  [--keys \"digit:7 multiply digit:6 equals\"] [--portable] [--snapshot FILE.png]";

/// The icon of the web version, drawn into pixels.
fn icon() -> egui::IconData {
    const SIZE: usize = 64;
    let mut rgba = vec![0u8; SIZE * SIZE * 4];
    let mut fill = |x: usize, y: usize, w: usize, h: usize, r: usize, color: [u8; 3]| {
        for py in y..y + h {
            for px in x..x + w {
                let dx = (x + r).saturating_sub(px).max((px + r + 1).saturating_sub(x + w));
                let dy = (y + r).saturating_sub(py).max((py + r + 1).saturating_sub(y + h));
                if dx * dx + dy * dy <= r * r {
                    rgba[(py * SIZE + px) * 4..(py * SIZE + px) * 4 + 4].copy_from_slice(&[color[0], color[1], color[2], 255]);
                }
            }
        }
    };
    fill(0, 0, 64, 64, 14, [0x1d, 0x26, 0x33]);
    fill(12, 10, 40, 13, 3, [0xe8, 0xee, 0xf6]);
    fill(33, 14, 15, 4, 1, [0x1d, 0x26, 0x33]);
    for (column, row) in [(0, 0), (1, 0), (2, 0), (0, 1), (1, 1)] {
        fill(12 + column * 15, 28 + row * 15, 10, 10, 3, [0x8f, 0xa3, 0xbd]);
    }
    fill(42, 43, 10, 10, 3, [0x3b, 0x82, 0xf6]);
    egui::IconData { rgba, width: SIZE as u32, height: SIZE as u32 }
}

fn main() -> eframe::Result {
    let mut options = Options::default();
    let mut size = [400.0f32, 700.0];
    let mut arguments = std::env::args().skip(1);
    while let Some(argument) = arguments.next() {
        let mut value = || arguments.next().unwrap_or_default();
        match argument.as_str() {
            "--mode" => options.mode = Some(value()),
            "--theme" => options.theme = Some(value()),
            "--variant" => options.variant = Some(value()),
            "--scheme" => options.scheme = Some(value()),
            "--lang" => options.lang = Some(value()),
            "--keys" => options.keys = value().split_whitespace().map(str::to_string).collect(),
            "--snapshot" => options.snapshot = Some(value().into()),
            "--portable" => options.portable = true,
            "--size" => {
                if let Some((w, h)) = value().split_once('x') {
                    if let (Ok(w), Ok(h)) = (w.parse::<f32>(), h.parse::<f32>()) {
                        size = [w.clamp(320.0, 4000.0), h.clamp(480.0, 3000.0)];
                    }
                }
            }
            _ => {
                eprintln!("{HELP}");
                return Ok(());
            }
        }
    }
    let native = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_title("PWF Calculator")
            .with_app_id("pwf-calculator")
            .with_inner_size(size)
            .with_min_inner_size([320.0, 480.0])
            .with_icon(icon()),
        // The window size is not stored; the program writes only its settings.
        persist_window: false,
        ..Default::default()
    };
    eframe::run_native("PWF Calculator", native, Box::new(|_| Ok(Box::new(App::new(options)))))
}
