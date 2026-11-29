//! The window: title bar, modes, the three calculators with history and
//! memory, menus, and settings.

use super::keys;
use super::platform;
use super::skin::{self, bevel, gradient, Form, Kind, Skin};
use super::text::{fill, lookup, Lang};
use super::views::{ConverterState, DateState, GraphState};
use super::widgets::{bold, button, fitted, grid, regular, Button};
use calc::converter::CATEGORIES;
use calc::format::{format_entry, format_expression, format_integer, format_value, read_expression, read_number, Pasted, Separators, ENGLISH, GERMAN};
use calc::functions::Angle;
use calc::machine::{Machine, Value, View};
use calc::programmer::{Programmer, ShiftMode};
use calc::scientific::Scientific;
use calc::standard::Standard;
use calc::theme_data::THEMES;
use eframe::egui::{self, Align2, Color32, Event, Pos2, Rect, Sense, Stroke, StrokeKind, Ui, UiBuilder, Vec2};
use std::collections::HashMap;
use std::time::{Duration, Instant};

pub const CALCULATORS: [&str; 5] = ["standard", "scientific", "graphing", "programmer", "date"];
const KEYS_ON_ERROR: [&str; 4] = ["clear", "clearEntry", "backspace", "equals"];
/// From this width on, history and memory stand beside the keys.
const WIDE: f32 = 660.0;

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Scheme {
    Auto,
    Light,
    Dark,
}

impl Scheme {
    fn code(self) -> &'static str {
        match self {
            Scheme::Auto => "auto",
            Scheme::Light => "light",
            Scheme::Dark => "dark",
        }
    }
    pub fn from_code(code: &str) -> Scheme {
        match code {
            "light" => Scheme::Light,
            "dark" => Scheme::Dark,
            _ => Scheme::Auto,
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Overlay {
    None,
    Modes,
    Settings,
    Panel,
    Trigonometry,
    Functions,
    Bitwise,
    Shifts,
}

#[derive(Default)]
pub struct Options {
    pub mode: Option<String>,
    pub theme: Option<String>,
    pub variant: Option<String>,
    pub scheme: Option<String>,
    pub lang: Option<String>,
    /// Keys to press at the start, for pictures and measurements.
    pub keys: Vec<String>,
    pub snapshot: Option<std::path::PathBuf>,
    /// Nothing is read from or written to the settings file.
    pub portable: bool,
}

pub struct App {
    lang: Lang,
    theme: String,
    variants: HashMap<String, String>,
    scheme: Scheme,
    mode: String,
    standard: Standard,
    scientific: Scientific,
    programmer: Programmer,
    converter: ConverterState,
    dates: DateState,
    graph: GraphState,
    second: bool,
    trig_second: bool,
    hyperbolic: bool,
    bit_keypad: bool,
    overlay: Overlay,
    memory_tab: bool,
    system_dark: bool,
    /// Asks the system for its high-contrast mode; the tests answer themselves.
    contrast_probe: fn() -> Option<bool>,
    contrast: Option<bool>,
    skin: Skin,
    applied: Option<(String, String, bool)>,
    flash: Option<(String, Instant)>,
    portable: bool,
    snapshot: Option<std::path::PathBuf>,
    frames: u32,
}

fn is_calculator(mode: &str) -> bool {
    matches!(mode, "standard" | "scientific" | "programmer")
}

pub fn is_mode(name: &str) -> bool {
    CALCULATORS.contains(&name) || name.strip_prefix("convert-").is_some_and(|id| CATEGORIES.iter().any(|c| c.id == id))
}

impl App {
    pub fn new(options: Options) -> App {
        let stored: HashMap<String, String> = if options.portable { HashMap::new() } else { platform::load_settings().into_iter().collect() };
        let locale = platform::locale();
        let choose = |given: &Option<String>, key: &str| given.clone().or_else(|| stored.get(key).cloned());
        let lang = match choose(&options.lang, "language").as_deref() {
            Some("de") => Lang::De,
            Some("en") => Lang::En,
            _ if locale.to_lowercase().starts_with("de") => Lang::De,
            _ => Lang::En,
        };
        let theme = choose(&options.theme, "theme").filter(|t| THEMES.iter().any(|x| x.id == t)).unwrap_or_else(|| "standard".into());
        let mut variants: HashMap<String, String> = stored
            .iter()
            .filter_map(|(k, v)| k.strip_prefix("variant.").map(|id| (id.to_string(), v.clone())))
            .collect();
        if let Some(variant) = &options.variant {
            variants.insert(theme.clone(), variant.clone());
        }
        let mode = choose(&options.mode, "mode").filter(|m| is_mode(m)).unwrap_or_else(|| "standard".into());
        let american = ["-US", "-LR", "-FM", "-MH", "-PW"].iter().any(|r| locale.ends_with(r));
        let mut app = App {
            lang,
            variants,
            scheme: Scheme::from_code(choose(&options.scheme, "scheme").as_deref().unwrap_or("auto")),
            standard: Standard::default(),
            scientific: Scientific::default(),
            programmer: Programmer::default(),
            converter: ConverterState::new(american),
            dates: DateState::new(),
            graph: GraphState::new(),
            second: false,
            trig_second: false,
            hyperbolic: false,
            bit_keypad: false,
            overlay: Overlay::None,
            memory_tab: false,
            system_dark: false,
            contrast_probe: platform::high_contrast,
            contrast: None,
            skin: Skin::build(&theme, "", false),
            applied: None,
            flash: None,
            portable: options.portable || options.snapshot.is_some(),
            snapshot: options.snapshot,
            frames: 0,
            theme,
            mode: "standard".into(),
        };
        app.set_mode(&mode);
        for key in &options.keys {
            app.press(key);
        }
        app
    }

    pub fn language(&self) -> Lang {
        self.lang
    }

    pub fn t(&self, key: &str) -> &'static str {
        lookup(self.lang, key)
    }

    fn separators(&self) -> Separators {
        if self.lang == Lang::De {
            GERMAN
        } else {
            ENGLISH
        }
    }

    fn variant(&self) -> &str {
        let data = skin::theme(&self.theme);
        let wanted = self.variants.get(&self.theme).map(String::as_str).unwrap_or("");
        skin::look(data, wanted).variant
    }

    fn save(&self) {
        if self.portable {
            return;
        }
        let mut entries: Vec<(&str, String)> = vec![
            ("language", self.lang.code().into()),
            ("theme", self.theme.clone()),
            ("scheme", self.scheme.code().into()),
            ("mode", self.mode.clone()),
        ];
        let variants: Vec<(String, String)> = self.variants.iter().map(|(k, v)| (format!("variant.{k}"), v.clone())).collect();
        entries.extend(variants.iter().map(|(k, v)| (k.as_str(), v.clone())));
        platform::save_settings(&entries);
    }

    pub fn mode_name(&self, mode: &str) -> String {
        match mode.strip_prefix("convert-").and_then(|id| CATEGORIES.iter().find(|c| c.id == id)) {
            Some(category) => category.names[self.lang.index()].to_string(),
            None => self.t(mode).to_string(),
        }
    }

    fn set_mode(&mut self, mode: &str) {
        if !is_mode(mode) {
            return;
        }
        self.mode = mode.to_string();
        self.overlay = Overlay::None;
        if let Some(category) = mode.strip_prefix("convert-") {
            self.converter.set_category(category);
        }
        if mode == "programmer" {
            self.memory_tab = true;
        }
        self.save();
    }

    fn machine(&self) -> &dyn Machine {
        match self.mode.as_str() {
            "scientific" => &self.scientific,
            "programmer" => &self.programmer,
            _ => &self.standard,
        }
    }
    fn machine_mut(&mut self) -> &mut dyn Machine {
        match self.mode.as_str() {
            "scientific" => &mut self.scientific,
            "programmer" => &mut self.programmer,
            _ => &mut self.standard,
        }
    }

    /// Every key of the window and the keyboard ends here.
    pub fn press(&mut self, key: &str) {
        if let Some(mode) = key.strip_prefix("mode:") {
            self.set_mode(mode);
            return;
        }
        match key {
            "openModes" => self.overlay = Overlay::Modes,
            "openSettings" => self.overlay = Overlay::Settings,
            "openTrigonometry" => self.overlay = Overlay::Trigonometry,
            "second" => self.second = !self.second,
            "trigSecond" => self.trig_second = !self.trig_second,
            "hyperbolic" => self.hyperbolic = !self.hyperbolic,
            "bitKeypad" => self.bit_keypad = !self.bit_keypad,
            "history" if is_calculator(&self.mode) && self.mode != "programmer" => {
                self.memory_tab = false;
                self.overlay = Overlay::Panel;
            }
            "memoryShow" => {
                self.memory_tab = true;
                self.overlay = Overlay::Panel;
            }
            _ if self.mode.starts_with("convert-") => self.converter.converter.press(key),
            _ if is_calculator(&self.mode) => {
                if self.machine().view().error.is_some() && !key.starts_with("digit:") && !KEYS_ON_ERROR.contains(&key) {
                    return;
                }
                self.machine_mut().press(key);
                // A function chosen from a menu closes it.
                if matches!(self.overlay, Overlay::Trigonometry | Overlay::Functions | Overlay::Bitwise | Overlay::Shifts) {
                    self.overlay = Overlay::None;
                }
            }
            _ => {}
        }
    }

    pub fn display_text(&self, view: &View) -> String {
        match (view.error, &view.entry, &view.value) {
            (Some(error), _, _) => {
                let code = error.code();
                self.t(&format!("error{}{}", code[..1].to_uppercase(), &code[1..])).to_string()
            }
            (None, Some(entry), _) => format_entry(entry, self.separators()),
            (None, None, Some(value)) => format_value(value, self.separators(), view.style),
            _ => String::new(),
        }
    }

    fn copy_text(&self) -> Option<String> {
        let plain = Separators { group: None, ..self.separators() };
        if self.mode.starts_with("convert-") {
            return Some(self.converter.copy(plain));
        }
        if self.mode == "date" {
            return Some(self.dates.result_text(self));
        }
        if !is_calculator(&self.mode) {
            return None;
        }
        let view = self.machine().view();
        match (view.error, view.entry, view.value) {
            (Some(_), _, _) => None,
            (None, Some(entry), _) => Some(format_entry(&entry, plain)),
            (None, None, Some(value)) => Some(format_value(&value, plain, view.style)),
            _ => None,
        }
    }

    fn paste(&mut self, text: &str) {
        let separators = self.separators();
        if self.mode.starts_with("convert-") {
            if let Some(number) = read_number(text, separators) {
                self.converter.converter.paste(&number);
            }
        } else if self.mode == "programmer" {
            self.programmer.paste(text);
        } else if is_calculator(&self.mode) {
            if let Some(number) = read_number(text, separators) {
                self.machine_mut().paste(&number);
            } else if let Some(steps) = read_expression(text, separators, self.mode == "scientific") {
                for step in steps {
                    match step {
                        Pasted::Number(number) => {
                            self.machine_mut().paste(&number);
                        }
                        Pasted::Key(key) => self.press(key),
                    }
                }
            }
        }
    }

    fn keyboard(&mut self, ui: &Ui, typing_in_field: bool) {
        let events = ui.input(|i| i.events.clone());
        let focused = ui.memory(|m| m.focused()).is_some();
        let date_or_graph = self.mode == "date" || self.mode == "graphing";
        // A mode shortcut comes with its digit as text, which must not be typed.
        let mut shortcut_text = false;
        for event in events {
            match event {
                Event::Text(_) if std::mem::take(&mut shortcut_text) => {}
                Event::Copy if !typing_in_field => {
                    if let Some(text) = self.copy_text() {
                        ui.ctx().copy_text(text);
                    }
                }
                Event::Paste(text) if !typing_in_field => self.paste(&text),
                Event::Text(text) if !typing_in_field && !date_or_graph && self.overlay == Overlay::None => {
                    for character in text.chars() {
                        if let Some(key) = keys::from_text(character, &self.mode) {
                            self.type_key(ui, &key);
                        }
                    }
                }
                Event::Key { key, pressed: true, modifiers, .. } => {
                    if key == egui::Key::Escape && self.overlay != Overlay::None {
                        self.overlay = Overlay::None;
                        continue;
                    }
                    let Some(name) = keys::from_key(key, modifiers, &self.mode) else { continue };
                    // Switching the mode works from everywhere, also from a field.
                    let switching = name.starts_with("mode:");
                    shortcut_text = switching;
                    if (typing_in_field && !switching) || self.overlay != Overlay::None {
                        continue;
                    }
                    if date_or_graph && !switching {
                        continue;
                    }
                    // A button reached with Tab keeps Enter for itself.
                    if name == "equals" && focused {
                        continue;
                    }
                    self.type_key(ui, name);
                }
                _ => {}
            }
        }
    }

    fn type_key(&mut self, ui: &Ui, key: &str) {
        if let Some(id) = ui.memory(|m| m.focused()) {
            ui.memory_mut(|m| m.surrender_focus(id));
        }
        self.flash = Some((key.to_string(), Instant::now()));
        self.press(key);
        ui.ctx().request_repaint_after(Duration::from_millis(130));
    }

    fn flashing(&self, key: &str) -> bool {
        self.flash.as_ref().is_some_and(|(k, at)| k == key && at.elapsed() < Duration::from_millis(120))
    }

    fn apply_skin(&mut self, ui: &Ui) {
        if let Some(theme) = ui.input(|i| i.raw.system_theme) {
            self.system_dark = theme == egui::Theme::Dark;
        }
        let dark = match self.scheme {
            Scheme::Auto => self.system_dark,
            Scheme::Light => false,
            Scheme::Dark => true,
        };
        // The high-contrast mode of the system comes before the chosen theme,
        // which stays chosen and returns when the mode is off again.
        self.contrast = (self.contrast_probe)();
        let wanted = match self.contrast {
            Some(dark) => ("high-contrast".to_string(), String::new(), dark),
            None => (self.theme.clone(), self.variant().to_string(), dark),
        };
        if self.applied.as_ref() == Some(&wanted) {
            return;
        }
        let fonts_change = self.applied.as_ref().is_none_or(|a| a.0 != wanted.0);
        self.skin = Skin::build(&wanted.0, &wanted.1, wanted.2);
        if fonts_change {
            ui.ctx().set_fonts(platform::fonts(&wanted.0));
        }
        let visuals = self.skin.visuals();
        let theme = if wanted.2 { egui::Theme::Dark } else { egui::Theme::Light };
        ui.ctx().set_theme(theme);
        ui.ctx().set_visuals_of(theme, visuals);
        ui.ctx().all_styles_mut(|style| {
            use egui::{FontId, TextStyle};
            let family = egui::FontFamily::Name(platform::REGULAR.into());
            style.text_styles.insert(TextStyle::Body, FontId::new(15.0, family.clone()));
            style.text_styles.insert(TextStyle::Button, FontId::new(15.0, family.clone()));
            style.text_styles.insert(TextStyle::Small, FontId::new(12.0, family.clone()));
            style.text_styles.insert(TextStyle::Heading, FontId::new(19.0, egui::FontFamily::Name(platform::BOLD.into())));
            style.spacing.interact_size.y = 30.0;
            style.spacing.button_padding = Vec2::new(10.0, 5.0);
        });
        self.applied = Some(wanted);
        // The new fonts are ready in the next frame.
        ui.ctx().request_repaint();
    }

    fn title_bar(&mut self, ui: &mut Ui, rect: Rect, wide: bool) {
        let skin = self.skin;
        let painter = ui.painter();
        match skin.form {
            Form::Bevel => gradient(painter, rect.shrink(2.0), skin.title[0], skin.title[1], true),
            Form::Luna => gradient(painter, rect, skin.title[0], skin.title[1], false),
            Form::Tiles | Form::Plain => {
                painter.rect_filled(rect, 0.0, skin.title[0]);
                if skin.form == Form::Plain {
                    painter.hline(rect.x_range(), rect.bottom() - 0.5, Stroke::new(1.0, skin.border));
                }
            }
        }
        // Bar buttons are drawn in the title's own colors.
        let bar = Skin { text: skin.title_ink, form: if skin.form == Form::Bevel { Form::Bevel } else { Form::Plain }, muted_face: skin::mix(skin.title[0], skin.title_ink, 0.18), stage: skin.title[0], ..skin };
        let bar = if skin.form == Form::Bevel { skin } else { bar };
        let side = rect.height() - 12.0;
        let square = |left: f32| Rect::from_min_size(Pos2::new(left, rect.top() + 6.0), Vec2::splat(side));
        let menu = square(rect.left() + 8.0);
        let mut spec = Button::new("bar-modes", "☰", Kind::Quiet);
        spec.name = self.t("modes");
        if skin.form == Form::Bevel {
            spec.kind = Kind::Function;
        }
        if button(ui, &bar, menu, spec) {
            self.overlay = Overlay::Modes;
        }
        let title = self.mode_name(&self.mode);
        let right_space = 2.0 * side + 24.0;
        fitted(ui.painter(), Pos2::new(menu.right() + 12.0, rect.center().y), Align2::LEFT_CENTER, &title, bold(19.0), skin.title_ink, rect.width() - menu.width() - right_space - 28.0);
        let settings = square(rect.right() - side - 8.0);
        let mut spec = Button::new("bar-settings", "⚙", Kind::Quiet);
        spec.name = self.t("settings");
        if skin.form == Form::Bevel {
            spec.kind = Kind::Function;
        }
        if button(ui, &bar, settings, spec) {
            self.overlay = Overlay::Settings;
        }
        if !wide && matches!(self.mode.as_str(), "standard" | "scientific") {
            let history = square(settings.left() - side - 6.0);
            let mut spec = Button::new("bar-history", "⟲", Kind::Quiet);
            spec.name = self.t("history");
            if skin.form == Form::Bevel {
                spec.kind = Kind::Function;
            }
            if button(ui, &bar, history, spec) {
                self.press("history");
            }
        }
    }

    /// One calculator key into a cell.
    #[allow(clippy::too_many_arguments)]
    fn key(&mut self, ui: &mut Ui, rect: Rect, key: &str, label: &str, name: &str, kind: Kind, size: f32, disabled: bool, selected: bool) {
        let skin = self.skin;
        let id = format!("key-{key}");
        let mut spec = Button::new(&id, label, kind);
        spec.name = if name.is_empty() { label } else { self.t(name) };
        spec.size = size;
        spec.disabled = disabled;
        spec.selected = selected;
        spec.flash = self.flashing(key);
        if button(ui, &skin, rect, spec) {
            self.press(key);
        }
    }

    fn calculator(&mut self, ui: &mut Ui, area: Rect, wide: bool) {
        let skin = self.skin;
        let mode = self.mode.clone();
        let view = self.machine().view();
        let memory_empty = self.machine().memory().is_empty();
        let failed = view.error.is_some();
        let blocked = |key: &str| failed && !key.starts_with("digit:") && !KEYS_ON_ERROR.contains(&key);

        // Heights from the bottom up; the display takes what is left.
        let rows: usize = match mode.as_str() {
            "scientific" => 7,
            "programmer" => 6,
            _ => 6,
        };
        let tight = area.height() < 560.0;
        let line = if tight { 28.0 } else { 34.0 };
        let radix_height = if mode == "programmer" { if tight { 68.0 } else { 88.0 } } else { 0.0 };
        let extra_lines = match mode.as_str() {
            "scientific" | "programmer" => 3.0,
            _ => 1.0,
        };
        let share = match mode.as_str() {
            "scientific" => 0.56,
            "programmer" => 0.50,
            _ => 0.62,
        };
        let free = area.height() - extra_lines * line - radix_height;
        let keypad_height = (area.height() * share).min(free - if tight { 52.0 } else { 90.0 }).max(rows as f32 * 22.0);
        let keypad = Rect::from_min_max(Pos2::new(area.left() + 3.0, area.bottom() - keypad_height), Pos2::new(area.right() - 3.0, area.bottom() - 3.0));
        let mut top = keypad.top();
        let mut strip = |height: f32| {
            top -= height;
            Rect::from_min_size(Pos2::new(area.left() + 3.0, top), Vec2::new(area.width() - 6.0, height - 2.0))
        };
        let menu_row = (mode != "standard").then(|| strip(line));
        let memory_row = strip(line);
        let angle_row = (mode != "standard").then(|| strip(line));
        let radix_rows = (mode == "programmer").then(|| strip(radix_height));
        let screen = Rect::from_min_max(area.min, Pos2::new(area.right(), top));

        // The display. Under the Bevel look it is a sunken field.
        let inner = if skin.form == Form::Bevel {
            let field = screen.shrink(4.0);
            ui.painter().rect_filled(field, 0.0, skin.field);
            bevel(ui.painter(), field, &skin, true);
            field.shrink2(Vec2::new(10.0, 6.0))
        } else {
            screen.shrink2(Vec2::new(14.0, 4.0))
        };
        let text = self.display_text(&view);
        let big = (inner.height() * 0.52).clamp(22.0, 52.0);
        let base_line = Pos2::new(inner.right(), inner.bottom());
        let used = fitted(ui.painter(), base_line, Align2::RIGHT_BOTTOM, &text, bold(if failed { big.min(24.0) } else { big }), skin.text, inner.width());
        let expression = format_expression(&view.expression, self.separators(), view.style);
        // A long calculation keeps its newest part in view.
        let clip = Rect::from_min_max(inner.min, Pos2::new(inner.right(), (inner.bottom() - used - 2.0).max(inner.top() + 16.0)));
        ui.painter().with_clip_rect(clip).text(clip.right_bottom(), Align2::RIGHT_BOTTOM, expression, regular(15.0), skin.text_muted);
        let response = ui.interact(screen, egui::Id::new("display"), Sense::hover());
        let spoken = text.clone();
        response.widget_info(|| egui::WidgetInfo::labeled(egui::WidgetType::Label, true, &spoken));

        if let Some(rect) = radix_rows {
            let value = match view.value {
                Some(Value::Bits(bits)) => Some(bits),
                _ => None,
            };
            let cells = grid(rect, 1, 4, 0.0);
            for (index, (key, label, base)) in [("baseHex", "HEX", 16u32), ("baseDec", "DEC", 10), ("baseOct", "OCT", 8), ("baseBin", "BIN", 2)].into_iter().enumerate() {
                let cell = cells[index];
                let click = ui.interact(cell, egui::Id::new(("radix", key)), Sense::click());
                let active = self.programmer.base == base;
                if active {
                    ui.painter().rect_filled(Rect::from_min_size(cell.left_top() + Vec2::new(0.0, 2.0), Vec2::new(4.0, cell.height() - 4.0)), 0.0, skin.accent);
                }
                if click.hovered() || click.has_focus() {
                    ui.painter().rect_stroke(cell, 2.0, Stroke::new(1.0, skin.focus), StrokeKind::Inside);
                }
                let font = if active { bold(13.0) } else { regular(13.0) };
                ui.painter().text(cell.left_center() + Vec2::new(12.0, 0.0), Align2::LEFT_CENTER, label, font.clone(), skin.text);
                let number = value.map(|bits| format_integer(bits, base, view.style.width, self.separators())).unwrap_or_default();
                fitted(ui.painter(), cell.left_center() + Vec2::new(56.0, 0.0), Align2::LEFT_CENTER, &number, font, skin.text, cell.width() - 62.0);
                if click.clicked() {
                    self.press(key);
                }
            }
        }

        if let Some(rect) = angle_row {
            let cells = grid(rect, 6, 1, 2.0);
            if mode == "scientific" {
                let angle = self.scientific.angle;
                let label = angle.code().to_uppercase();
                let name = match angle {
                    Angle::Deg => "angleDeg",
                    Angle::Rad => "angleRad",
                    Angle::Grad => "angleGrad",
                };
                self.key(ui, cells[0], "angle", &label, name, Kind::Quiet, 13.0, failed, false);
                let on = self.scientific.exponent_notation;
                self.key(ui, cells[1], "fe", "F-E", "fe", Kind::Quiet, 13.0, failed, on);
            } else {
                let on = self.bit_keypad;
                self.key(ui, cells[0], "bitKeypad", "0101", "bitKeypad", Kind::Quiet, 13.0, false, on);
                let word = self.programmer.word.name();
                self.key(ui, cells[1], "nextWord", word, "", Kind::Quiet, 13.0, failed, false);
            }
        }

        let mut memory_keys = vec![("memoryClear", "MC"), ("memoryRecall", "MR"), ("memoryAdd", "M+"), ("memorySubtract", "M−"), ("memoryStore", "MS")];
        if !wide {
            memory_keys.push(("memoryShow", "M▾"));
        }
        let cells = grid(memory_row, memory_keys.len(), 1, 2.0);
        for (cell, (key, label)) in cells.into_iter().zip(memory_keys) {
            let empty = memory_empty && matches!(key, "memoryClear" | "memoryRecall" | "memoryShow");
            self.key(ui, cell, key, label, key, Kind::Quiet, 13.0, empty || blocked(key), false);
        }

        if let Some(rect) = menu_row {
            let cells = grid(rect, 2, 1, 4.0);
            let menus: [(Overlay, &str); 2] = if mode == "scientific" {
                [(Overlay::Trigonometry, "trigonometry"), (Overlay::Functions, "functions")]
            } else {
                [(Overlay::Bitwise, "bitwise"), (Overlay::Shifts, "bitShift")]
            };
            for (cell, (overlay, key)) in cells.into_iter().zip(menus) {
                let label = format!("{}  ▾", self.t(key));
                let mut spec = Button::new(key, &label, Kind::Quiet);
                spec.size = 13.0;
                spec.disabled = failed;
                if button(ui, &skin, cell, spec) {
                    self.overlay = overlay;
                }
            }
        }

        let size = (keypad.height() / rows as f32 * 0.36).clamp(13.0, 22.0);
        match mode.as_str() {
            "standard" => self.standard_keys(ui, keypad, size, &blocked),
            "scientific" => self.scientific_keys(ui, keypad, size, &view, &blocked),
            _ if self.bit_keypad => self.bits(ui, keypad, &view),
            _ => self.programmer_keys(ui, keypad, size, &view, &blocked),
        }
    }

    fn pad(&mut self, ui: &mut Ui, rect: Rect, columns: usize, size: f32, keys: &[(String, String, &'static str, Kind, bool, bool)]) {
        let rows = keys.len().div_ceil(columns);
        for (cell, (key, label, name, kind, disabled, selected)) in grid(rect, columns, rows, 2.0).into_iter().zip(keys) {
            if key.is_empty() {
                continue;
            }
            let size = if *kind == Kind::Digit { size * 1.12 } else { size };
            self.key(ui, cell, key, label, name, *kind, size, *disabled, *selected);
        }
    }

    fn standard_keys(&mut self, ui: &mut Ui, rect: Rect, size: f32, blocked: &dyn Fn(&str) -> bool) {
        let decimal = self.separators().decimal.to_string();
        use Kind::{Accent, Digit, Function};
        let layout: [(&str, &str, &'static str, Kind); 24] = [
            ("percent", "%", "percent", Function), ("clearEntry", "CE", "clearEntry", Function), ("clear", "C", "clear", Function), ("backspace", "⌫", "backspace", Function),
            ("reciprocal", "¹/x", "reciprocal", Function), ("square", "x²", "square", Function), ("sqrt", "²√x", "sqrt", Function), ("divide", "÷", "divide", Function),
            ("digit:7", "7", "", Digit), ("digit:8", "8", "", Digit), ("digit:9", "9", "", Digit), ("multiply", "×", "multiply", Function),
            ("digit:4", "4", "", Digit), ("digit:5", "5", "", Digit), ("digit:6", "6", "", Digit), ("minus", "−", "minus", Function),
            ("digit:1", "1", "", Digit), ("digit:2", "2", "", Digit), ("digit:3", "3", "", Digit), ("plus", "+", "plus", Function),
            ("negate", "+/−", "negate", Digit), ("digit:0", "0", "", Digit), ("decimal", "", "decimal", Digit), ("equals", "=", "equals", Accent),
        ];
        let keys: Vec<_> = layout
            .iter()
            .map(|&(key, label, name, kind)| (key.to_string(), if key == "decimal" { decimal.clone() } else { label.to_string() }, name, kind, blocked(key), false))
            .collect();
        self.pad(ui, rect, 4, size, &keys);
    }

    fn scientific_keys(&mut self, ui: &mut Ui, rect: Rect, size: f32, view: &View, blocked: &dyn Fn(&str) -> bool) {
        let decimal = self.separators().decimal.to_string();
        use Kind::{Accent, Digit, Function};
        // The first column has a second function.
        let first: [(&str, &str, &'static str); 6] = if self.second {
            [("cube", "x³", "cube"), ("cuberoot", "³√x", "cuberoot"), ("yroot", "ʸ√x", "yroot"), ("pow2", "2ˣ", "pow2"), ("logbase", "logᵧx", "logbase"), ("powe", "eˣ", "powe")]
        } else {
            [("square", "x²", "square"), ("sqrt", "²√x", "sqrt"), ("power", "xʸ", "power"), ("pow10", "10ˣ", "pow10"), ("log", "log", "log"), ("ln", "ln", "ln")]
        };
        let clear = if view.entry.is_some() && view.error.is_none() { ("clearEntry", "CE", "clearEntry") } else { ("clear", "C", "clear") };
        let open = if view.parentheses > 0 { format!("({}", view.parentheses) } else { "(".to_string() };
        let mut layout: Vec<(&str, String, &'static str, Kind)> = vec![("second", "2nd".into(), "second", Function), ("pi", "π".into(), "pi", Function), ("euler", "e".into(), "euler", Function), (clear.0, clear.1.into(), clear.2, Function), ("backspace", "⌫".into(), "backspace", Function)];
        let rows: [[(&str, &str, &'static str, Kind); 4]; 6] = [
            [("reciprocal", "¹/x", "reciprocal", Function), ("abs", "|x|", "abs", Function), ("exponentEntry", "exp", "exponentEntry", Function), ("mod", "mod", "mod", Function)],
            [("openParenthesis", "(", "openParenthesis", Function), ("closeParenthesis", ")", "closeParenthesis", Function), ("factorial", "n!", "factorial", Function), ("divide", "÷", "divide", Function)],
            [("digit:7", "7", "", Digit), ("digit:8", "8", "", Digit), ("digit:9", "9", "", Digit), ("multiply", "×", "multiply", Function)],
            [("digit:4", "4", "", Digit), ("digit:5", "5", "", Digit), ("digit:6", "6", "", Digit), ("minus", "−", "minus", Function)],
            [("digit:1", "1", "", Digit), ("digit:2", "2", "", Digit), ("digit:3", "3", "", Digit), ("plus", "+", "plus", Function)],
            [("negate", "+/−", "negate", Digit), ("digit:0", "0", "", Digit), ("decimal", "", "decimal", Digit), ("equals", "=", "equals", Accent)],
        ];
        for (row, rest) in rows.iter().enumerate() {
            layout.push((first[row].0, first[row].1.into(), first[row].2, Function));
            for &(key, label, name, kind) in rest {
                let label = match key {
                    "decimal" => decimal.clone(),
                    "openParenthesis" => open.clone(),
                    _ => label.to_string(),
                };
                layout.push((key, label, name, kind));
            }
        }
        let second = self.second;
        let keys: Vec<_> = layout
            .into_iter()
            .map(|(key, label, name, kind)| (key.to_string(), label, name, kind, key != "second" && blocked(key), key == "second" && second))
            .collect();
        self.pad(ui, rect, 5, size, &keys);
    }

    fn programmer_keys(&mut self, ui: &mut Ui, rect: Rect, size: f32, view: &View, blocked: &dyn Fn(&str) -> bool) {
        use Kind::{Accent, Digit, Function};
        let base = self.programmer.base;
        let clear = if view.error.is_none() && view.entry.is_some() { ("clearEntry", "CE") } else { ("clear", "C") };
        let layout: [(&str, &str, &'static str, Kind); 30] = [
            ("digit:A", "A", "", Digit), ("shiftLeft", "<<", "shiftLeft", Function), ("shiftRight", ">>", "shiftRight", Function), (clear.0, clear.1, "clear", Function), ("backspace", "⌫", "backspace", Function),
            ("digit:B", "B", "", Digit), ("openParenthesis", "(", "openParenthesis", Function), ("closeParenthesis", ")", "closeParenthesis", Function), ("mod", "%", "mod", Function), ("divide", "÷", "divide", Function),
            ("digit:C", "C", "", Digit), ("digit:7", "7", "", Digit), ("digit:8", "8", "", Digit), ("digit:9", "9", "", Digit), ("multiply", "×", "multiply", Function),
            ("digit:D", "D", "", Digit), ("digit:4", "4", "", Digit), ("digit:5", "5", "", Digit), ("digit:6", "6", "", Digit), ("minus", "−", "minus", Function),
            ("digit:E", "E", "", Digit), ("digit:1", "1", "", Digit), ("digit:2", "2", "", Digit), ("digit:3", "3", "", Digit), ("plus", "+", "plus", Function),
            ("digit:F", "F", "", Digit), ("negate", "+/−", "negate", Digit), ("digit:0", "0", "", Digit), ("decimal", ".", "decimal", Digit), ("equals", "=", "equals", Accent),
        ];
        let keys: Vec<_> = layout
            .iter()
            .map(|&(key, label, name, kind)| {
                // Digits that do not belong to the base stay visible but off.
                let foreign = key.strip_prefix("digit:").and_then(|d| u32::from_str_radix(d, 16).ok()).is_some_and(|d| d >= base);
                let label = if key == "openParenthesis" && view.parentheses > 0 { format!("({}", view.parentheses) } else { label.to_string() };
                (key.to_string(), label, name, kind, foreign || key == "decimal" || blocked(key), false)
            })
            .collect();
        self.pad(ui, rect, 5, size, &keys);
    }

    fn bits(&mut self, ui: &mut Ui, rect: Rect, view: &View) {
        let skin = self.skin;
        let value = match view.value {
            Some(Value::Bits(bits)) => bits,
            _ => 0,
        };
        let width = view.style.width;
        for (index, nibble) in grid(rect, 4, 4, 8.0).into_iter().enumerate() {
            let group = 15 - index as u32;
            let cells = grid(Rect::from_min_size(nibble.min, Vec2::new(nibble.width(), nibble.height() - 14.0)), 4, 1, 0.0);
            for (column, cell) in cells.into_iter().enumerate() {
                let bit = group * 4 + 3 - column as u32;
                let enabled = bit < width && view.error.is_none();
                let set = enabled && (value >> bit) & 1 == 1;
                let response = ui.interact(cell, egui::Id::new(("bit", bit)), if enabled { Sense::click() } else { Sense::hover() });
                if response.hovered() && enabled || response.has_focus() {
                    ui.painter().rect_stroke(cell, 3.0, Stroke::new(1.0, skin.focus), StrokeKind::Inside);
                }
                let color = if !enabled { skin::mix(skin.text, skin.stage, 0.72) } else if set { skin.accent } else { skin.text };
                let font = if set { bold(16.0) } else { regular(16.0) };
                ui.painter().text(cell.center(), Align2::CENTER_CENTER, if set { "1" } else { "0" }, font, color);
                let label = fill(self.t("bitLabel"), &[("bit", &bit.to_string()), ("value", if set { "1" } else { "0" })]);
                response.widget_info(|| egui::WidgetInfo::labeled(egui::WidgetType::Button, enabled, &label));
                if response.clicked() && enabled {
                    self.programmer.toggle_bit(bit);
                }
            }
            ui.painter().text(nibble.right_bottom(), Align2::RIGHT_BOTTOM, (group * 4).to_string(), regular(10.0), skin.text_muted);
        }
    }

    /// History and memory, beside the keys or as a sheet over them.
    fn panel(&mut self, ui: &mut Ui, rect: Rect, sheet: bool) {
        let skin = self.skin;
        let mut inner = rect.shrink(8.0);
        let with_history = self.mode != "programmer";
        let tabs = Rect::from_min_size(inner.min, Vec2::new(inner.width() - if sheet { 40.0 } else { 0.0 }, 32.0));
        let cells = grid(tabs, 2, 1, 2.0);
        if with_history {
            let mut spec = Button::new("tab-history", self.t("history"), Kind::Quiet);
            spec.size = 14.0;
            spec.selected = !self.memory_tab;
            if button(ui, &skin, cells[0], spec) {
                self.memory_tab = false;
            }
        } else {
            self.memory_tab = true;
        }
        let mut spec = Button::new("tab-memory", self.t("memory"), Kind::Quiet);
        spec.size = 14.0;
        spec.selected = self.memory_tab;
        if button(ui, &skin, cells[1], spec) {
            self.memory_tab = true;
        }
        if sheet {
            let close = Rect::from_min_size(Pos2::new(inner.right() - 34.0, inner.top()), Vec2::new(34.0, 32.0));
            let mut spec = Button::new("panel-close", "×", Kind::Quiet);
            spec.name = self.t("close");
            if button(ui, &skin, close, spec) {
                self.overlay = Overlay::None;
            }
        }
        inner.min.y += 40.0;

        let style = self.machine().view().style;
        let separators = self.separators();
        let memory: Vec<String> = self.machine().memory().iter().map(|v| format_value(v, separators, style)).collect();
        let history: Vec<(String, String)> = self
            .machine()
            .history()
            .iter()
            .map(|h| (format_expression(&h.expression, separators, style), format_value(&h.result, separators, style)))
            .collect();
        let empty = if self.memory_tab { memory.is_empty() } else { history.is_empty() };
        let list_rect = Rect::from_min_max(inner.min, Pos2::new(inner.right(), inner.bottom() - 36.0));
        let mut action: Option<(usize, &str)> = None;
        ui.scope_builder(UiBuilder::new().max_rect(list_rect), |ui| {
            ui.set_clip_rect(list_rect);
            if empty {
                ui.label(egui::RichText::new(self.t(if self.memory_tab { "memoryEmpty" } else { "historyEmpty" })).color(skin.text_muted));
                return;
            }
            egui::ScrollArea::vertical().id_salt(("panel", self.memory_tab)).auto_shrink([false, false]).show(ui, |ui| {
                let width = ui.available_width();
                if self.memory_tab {
                    for (index, value) in memory.iter().enumerate() {
                        let (row, response) = ui.allocate_exact_size(Vec2::new(width, 34.0), Sense::click());
                        if response.hovered() || response.has_focus() {
                            ui.painter().rect_filled(row, skin.radius.min(6.0), skin.muted_face);
                        }
                        fitted(ui.painter(), row.right_center() - Vec2::new(8.0, 0.0), Align2::RIGHT_CENTER, value, bold(20.0), skin.text, width - 16.0);
                        if response.clicked() {
                            action = Some((index, "recall"));
                        }
                        let (tools, _) = ui.allocate_exact_size(Vec2::new(width, 26.0), Sense::hover());
                        let cells = grid(Rect::from_min_max(Pos2::new(tools.right() - 150.0, tools.top()), tools.max), 3, 1, 3.0);
                        for (cell, (name, label)) in cells.into_iter().zip([("remove", "MC"), ("add", "M+"), ("subtract", "M−")]) {
                            let id = format!("memory-{name}-{index}");
                            let mut spec = Button::new(&id, label, Kind::Function);
                            spec.size = 12.0;
                            if button(ui, &skin, cell, spec) {
                                action = Some((index, name));
                            }
                        }
                        ui.separator();
                    }
                } else {
                    for (index, (line, value)) in history.iter().enumerate() {
                        let (row, response) = ui.allocate_exact_size(Vec2::new(width, 52.0), Sense::click());
                        if response.hovered() || response.has_focus() {
                            ui.painter().rect_filled(row, skin.radius.min(6.0), skin.muted_face);
                        }
                        fitted(ui.painter(), row.right_top() + Vec2::new(-8.0, 6.0), Align2::RIGHT_TOP, line, regular(13.0), skin.text_muted, width - 16.0);
                        fitted(ui.painter(), row.right_bottom() - Vec2::new(8.0, 4.0), Align2::RIGHT_BOTTOM, value, bold(19.0), skin.text, width - 16.0);
                        if response.clicked() {
                            action = Some((index, "history"));
                        }
                    }
                }
            });
        });
        if let Some((index, name)) = action {
            match name {
                "recall" => self.machine_mut().memory_recall_at(index),
                "remove" => self.machine_mut().memory_remove(index),
                "add" => self.machine_mut().memory_add_at(index, false),
                "subtract" => self.machine_mut().memory_add_at(index, true),
                _ => self.machine_mut().history_recall(index),
            }
            if sheet && matches!(name, "recall" | "history") {
                self.overlay = Overlay::None;
            }
        }
        if !empty {
            let clear = Rect::from_min_size(Pos2::new(inner.right() - 160.0, inner.bottom() - 30.0), Vec2::new(160.0, 30.0));
            let label = self.t(if self.memory_tab { "memoryClearAll" } else { "historyClear" });
            let mut spec = Button::new("panel-clear", label, Kind::Quiet);
            spec.size = 13.0;
            if button(ui, &skin, clear, spec) {
                let key = if self.memory_tab { "memoryClear" } else { "historyClear" };
                self.machine_mut().press(key);
            }
        }
    }

    fn menu_overlay(&mut self, ui: &mut Ui) {
        let entries: Vec<(String, String, bool)> = match self.overlay {
            Overlay::Trigonometry => {
                let mut list = vec![("trigSecond".to_string(), "2nd".to_string(), self.trig_second), ("hyperbolic".into(), "hyp".into(), self.hyperbolic), (String::new(), String::new(), false)];
                for name in ["sin", "cos", "tan", "sec", "csc", "cot"] {
                    let key = format!("{}{name}{}", if self.trig_second { "a" } else { "" }, if self.hyperbolic { "h" } else { "" });
                    let face = format!("{name}{}{}", if self.hyperbolic { "h" } else { "" }, if self.trig_second { "⁻¹" } else { "" });
                    list.push((key, face, false));
                }
                list
            }
            Overlay::Functions => [("abs", "|x|"), ("floor", "⌊x⌋"), ("ceil", "⌈x⌉"), ("rand", "rand"), ("dms", "→dms"), ("degrees", "→deg")]
                .iter()
                .map(|&(k, f)| (k.to_string(), f.to_string(), false))
                .collect(),
            Overlay::Bitwise => ["and", "or", "not", "nand", "nor", "xor"].iter().map(|&k| (k.to_string(), k.to_uppercase(), false)).collect(),
            _ => [("shiftArithmetic", "shift_arithmetic", ShiftMode::Arithmetic), ("shiftLogical", "shift_logical", ShiftMode::Logical), ("shiftRotate", "shift_rotate", ShiftMode::Rotate), ("shiftCarry", "shift_carry", ShiftMode::Carry)]
                .iter()
                .map(|&(k, label, mode)| (k.to_string(), self.t(label).to_string(), self.programmer.shift_mode == mode))
                .collect(),
        };
        let columns = if self.overlay == Overlay::Shifts { 1 } else { 3 };
        let rows = entries.len().div_ceil(columns);
        let response = egui::Modal::new(egui::Id::new("menu")).show(ui.ctx(), |ui| {
            let width = (ui.ctx().content_rect().width() - 60.0).min(320.0);
            let (rect, _) = ui.allocate_exact_size(Vec2::new(width, rows as f32 * 44.0), Sense::hover());
            for (cell, (key, label, selected)) in grid(rect, columns, rows, 3.0).into_iter().zip(&entries) {
                if !key.is_empty() {
                    self.key(ui, cell, key, label, "", Kind::Function, 15.0, false, *selected);
                }
            }
        });
        if response.should_close() {
            self.overlay = Overlay::None;
        }
    }

    fn modes_overlay(&mut self, ui: &mut Ui) {
        let skin = self.skin;
        let mut chosen = None;
        let response = egui::Modal::new(egui::Id::new("modes")).show(ui.ctx(), |ui| {
            let screen = ui.ctx().content_rect();
            let width = (screen.width() - 60.0).min(420.0);
            ui.set_width(width);
            egui::ScrollArea::vertical().max_height(screen.height() - 90.0).show(ui, |ui| {
                let converters: Vec<String> = CATEGORIES.iter().map(|c| format!("convert-{}", c.id)).collect();
                let calculators: Vec<String> = CALCULATORS.iter().map(|m| m.to_string()).collect();
                for (heading, list) in [("groupCalculator", calculators), ("groupConverter", converters)] {
                    ui.heading(self.t(heading));
                    let columns = if width > 340.0 { 2 } else { 1 };
                    let rows = list.len().div_ceil(columns);
                    let (rect, _) = ui.allocate_exact_size(Vec2::new(width - 12.0, rows as f32 * 38.0), Sense::hover());
                    for (cell, mode) in grid(rect, columns, rows, 4.0).into_iter().zip(&list) {
                        let label = self.mode_name(mode);
                        let mut spec = Button::new(mode, &label, Kind::Function);
                        spec.size = 14.0;
                        spec.selected = *mode == self.mode;
                        if button(ui, &skin, cell, spec) {
                            chosen = Some(mode.clone());
                        }
                    }
                    ui.add_space(6.0);
                }
            });
        });
        if let Some(mode) = chosen {
            self.set_mode(&mode);
        } else if response.should_close() {
            self.overlay = Overlay::None;
        }
    }

    fn settings_overlay(&mut self, ui: &mut Ui) {
        let mut changed = false;
        let mut close = false;
        let response = egui::Modal::new(egui::Id::new("settings")).show(ui.ctx(), |ui| {
            let screen = ui.ctx().content_rect();
            let width = (screen.width() - 60.0).min(400.0);
            ui.set_width(width);
            egui::ScrollArea::vertical().max_height(screen.height() - 100.0).show(ui, |ui| {
                ui.heading(self.t("settings"));
                ui.add_space(4.0);
                if self.contrast.is_some() {
                    ui.small(self.t("systemContrast"));
                }
                let note = |full: bool, app: &App| app.t(if full { "themeFull" } else { "themeColors" });
                ui.label(self.t("theme"));
                let current = skin::theme(&self.theme);
                egui::ComboBox::from_id_salt("theme").width(width - 20.0).selected_text(format!("{} · {}", current.name, note(skin::is_translated(current.id), self))).height(320.0).show_ui(ui, |ui| {
                    for data in THEMES {
                        let label = format!("{} · {}", data.name, note(skin::is_translated(data.id), self));
                        if ui.selectable_label(self.theme == data.id, label).clicked() {
                            self.theme = data.id.to_string();
                            changed = true;
                        }
                    }
                });
                ui.label(self.t("variation"));
                let current = skin::theme(&self.theme);
                let variant = self.variant().to_string();
                ui.add_enabled_ui(current.looks.len() > 1, |ui| {
                    let name = skin::look(current, &variant).names[self.lang.index()];
                    egui::ComboBox::from_id_salt("variant").width(width - 20.0).selected_text(name).show_ui(ui, |ui| {
                        for look in current.looks {
                            if ui.selectable_label(variant == look.variant, look.names[self.lang.index()]).clicked() {
                                self.variants.insert(self.theme.clone(), look.variant.to_string());
                                changed = true;
                            }
                        }
                    });
                });
                ui.label(self.t("colorScheme"));
                let names = [(Scheme::Auto, "schemeAuto"), (Scheme::Light, "schemeLight"), (Scheme::Dark, "schemeDark")];
                let selected = names.iter().find(|n| n.0 == self.scheme).map(|n| self.t(n.1)).unwrap_or("");
                egui::ComboBox::from_id_salt("scheme").width(width - 20.0).selected_text(selected).show_ui(ui, |ui| {
                    for (scheme, key) in names {
                        if ui.selectable_label(self.scheme == scheme, self.t(key)).clicked() {
                            self.scheme = scheme;
                            changed = true;
                        }
                    }
                });
                ui.label(self.t("language"));
                egui::ComboBox::from_id_salt("language").width(width - 20.0).selected_text(if self.lang == Lang::De { "Deutsch" } else { "English" }).show_ui(ui, |ui| {
                    for (lang, name) in [(Lang::De, "Deutsch"), (Lang::En, "English")] {
                        if ui.selectable_label(self.lang == lang, name).clicked() {
                            self.lang = lang;
                            changed = true;
                        }
                    }
                });
                ui.add_space(6.0);
                ui.small(self.t("themeNote"));
                ui.add_space(8.0);
                ui.heading(self.t("shortcuts"));
                ui.small(self.t("nativeKeys"));
                ui.add_space(8.0);
                ui.heading(self.t("about"));
                ui.small(format!("{} {}", self.t("appName"), env!("CARGO_PKG_VERSION")));
                ui.small(self.t("nativeAbout"));
                ui.small(self.t("nativeCredit"));
            });
            ui.add_space(6.0);
            if ui.button(self.t("close")).clicked() {
                close = true;
            }
        });
        if changed {
            self.save();
        }
        // A click on a list entry outside the dialog must not close it.
        if close || (response.should_close() && !egui::Popup::is_any_open(ui.ctx())) {
            self.overlay = Overlay::None;
        }
    }

    fn pictures(&mut self, ui: &Ui) {
        let Some(path) = self.snapshot.clone() else { return };
        self.frames += 1;
        let image = ui.input(|i| {
            i.events.iter().find_map(|e| match e {
                Event::Screenshot { image, .. } => Some(image.clone()),
                _ => None,
            })
        });
        if let Some(image) = image {
            if let Err(error) = super::snapshot::write_png(&path, &image) {
                eprintln!("{error}");
            }
            ui.ctx().send_viewport_cmd(egui::ViewportCommand::Close);
            return;
        }
        if self.frames == 20 {
            ui.ctx().send_viewport_cmd(egui::ViewportCommand::Screenshot(egui::UserData::default()));
        }
        ui.ctx().request_repaint();
    }
}

impl eframe::App for App {
    fn clear_color(&self, _visuals: &egui::Visuals) -> [f32; 4] {
        self.skin.stage.to_normalized_gamma_f32()
    }

    fn ui(&mut self, ui: &mut Ui, _frame: &mut eframe::Frame) {
        self.frame(ui);
    }
}

impl App {
    /// One frame of the window; the tests call it without a real window.
    pub fn frame(&mut self, ui: &mut Ui) {
        self.apply_skin(ui);
        // The first frame only loads the fonts.
        if !ui.ctx().fonts(|f| f.definitions().families.contains_key(&egui::FontFamily::Name(platform::BOLD.into()))) {
            ui.ctx().request_repaint();
            return;
        }
        let skin = self.skin;
        let full = ui.max_rect();
        ui.painter().rect_filled(full, 0.0, skin.stage);
        let typing = ui.ctx().text_edit_focused();
        self.keyboard(ui, typing);

        let wide = full.width() >= WIDE && is_calculator(&self.mode);
        let panel_width = if wide { (full.width() * 0.34).clamp(240.0, 340.0) } else { 0.0 };
        let main = Rect::from_min_max(full.min, Pos2::new(full.right() - panel_width, full.bottom()));
        let bar = Rect::from_min_size(main.min, Vec2::new(main.width(), 48.0));
        let body = Rect::from_min_max(Pos2::new(main.left(), bar.bottom() + 1.0), main.max);
        self.title_bar(ui, bar, wide);
        match self.mode.as_str() {
            "standard" | "scientific" | "programmer" => self.calculator(ui, body, wide),
            "date" => {
                let mut dates = std::mem::take(&mut self.dates);
                dates.show(ui, body, self, &skin);
                self.dates = dates;
            }
            "graphing" => {
                let mut graph = std::mem::take(&mut self.graph);
                graph.show(ui, body, self.lang, &skin);
                self.graph = graph;
            }
            _ => {
                let mut converter = std::mem::replace(&mut self.converter, ConverterState::new(false));
                if let Some(key) = converter.show(ui, body, self.lang, &skin) {
                    converter.converter.press(&key);
                }
                self.converter = converter;
            }
        }
        if wide {
            let side = Rect::from_min_max(Pos2::new(main.right(), full.top()), full.max);
            ui.painter().vline(side.left() + 0.5, side.y_range(), Stroke::new(1.0, skin.border));
            self.panel(ui, side, false);
            if self.overlay == Overlay::Panel {
                self.overlay = Overlay::None;
            }
        }
        match self.overlay {
            Overlay::None => {}
            Overlay::Panel => {
                let mut open = true;
                let response = egui::Modal::new(egui::Id::new("sheet")).show(ui.ctx(), |ui| {
                    let screen = ui.ctx().content_rect();
                    let size = Vec2::new((screen.width() - 40.0).min(420.0), (screen.height() * 0.7).min(460.0));
                    let (rect, _) = ui.allocate_exact_size(size, Sense::hover());
                    self.panel(ui, rect, true);
                    open = self.overlay == Overlay::Panel;
                });
                if open && response.should_close() {
                    self.overlay = Overlay::None;
                }
            }
            Overlay::Modes => self.modes_overlay(ui),
            Overlay::Settings => self.settings_overlay(ui),
            _ => self.menu_overlay(ui),
        }
        // A hairline around the whole window under the Bevel look.
        if skin.form == Form::Bevel {
            bevel(&ui.painter().clone().with_layer_id(egui::LayerId::background()), full, &Skin { face: Color32::TRANSPARENT, ..skin }, false);
        }
        self.pictures(ui);
    }
}

#[cfg(test)]
mod tests {
    //! The window without a screen: real pointer and keyboard events go in.
    use super::*;
    use eframe::egui::{Id, Key, Modifiers, PointerButton, RawInput};

    struct Window {
        context: egui::Context,
        app: App,
        size: Vec2,
        time: f64,
    }

    impl Window {
        fn open(mode: &str, size: [f32; 2]) -> Window {
            let options = Options { mode: Some(mode.into()), lang: Some("de".into()), theme: Some("standard".into()), scheme: Some("dark".into()), portable: true, ..Options::default() };
            let mut window = Window { context: egui::Context::default(), app: App::new(options), size: Vec2::new(size[0], size[1]), time: 0.0 };
            // The tests must not depend on how this computer is set up.
            window.app.contrast_probe = || None;
            for _ in 0..4 {
                window.send(Vec::new());
            }
            window
        }
        fn send(&mut self, events: Vec<Event>) {
            self.time += 0.2;
            let input = RawInput { screen_rect: Some(Rect::from_min_size(Pos2::ZERO, self.size)), time: Some(self.time), events, ..RawInput::default() };
            let app = &mut self.app;
            let mut output = self.context.run_ui(input, |ui| app.frame(ui));
            // The font texture is not needed without a screen.
            output.textures_delta.clear();
        }
        fn type_text(&mut self, text: &str) {
            for character in text.chars() {
                self.send(vec![Event::Text(character.to_string())]);
            }
        }
        fn key(&mut self, key: Key, modifiers: Modifiers) {
            self.send(vec![Event::Key { key, physical_key: None, pressed: true, repeat: false, modifiers }]);
            self.send(vec![Event::Key { key, physical_key: None, pressed: false, repeat: false, modifiers }]);
        }
        /// Alt and a digit as the window library reports them: the key and, in
        /// the same frame, the digit as text. Only Ctrl holds that text back.
        fn alt(&mut self, key: Key, text: &str) {
            let event = |pressed| Event::Key { key, physical_key: None, pressed, repeat: false, modifiers: Modifiers::ALT };
            self.send(vec![event(true), Event::Text(text.to_string())]);
            self.send(vec![event(false)]);
        }
        fn click(&mut self, id: &str) {
            let response = self.context.read_response(Id::new(("pwf-button", id))).unwrap_or_else(|| panic!("no button {id}"));
            let at = response.rect.center();
            let press = |pressed| Event::PointerButton { pos: at, button: PointerButton::Primary, pressed, modifiers: Modifiers::NONE };
            self.send(vec![Event::PointerMoved(at)]);
            self.send(vec![press(true)]);
            self.send(vec![press(false)]);
            self.send(Vec::new());
        }
        fn display(&self) -> String {
            let view = self.app.machine().view();
            self.app.display_text(&view)
        }
    }

    /// Five failures reported for the Windows calculator (microsoft/calculator
    /// #2451, #2447, #2067, #2114, and lost keys after a mode switch).
    mod reported_failures {
        use super::*;

        fn paste(window: &mut Window, text: &str) {
            window.send(vec![Event::Paste(text.to_string())]);
        }

        #[test]
        fn implied_multiplication_keeps_the_first_summand() {
            for keys in ["900+(25)2", "900+(25)*2"] {
                let mut window = Window::open("scientific", [400.0, 700.0]);
                window.type_text(keys);
                window.key(Key::Enter, Modifiers::NONE);
                assert_eq!(window.display(), "950", "{keys}");
            }
        }

        #[test]
        fn the_keyboard_survives_a_visit_to_the_graphing_mode() {
            let mut window = Window::open("scientific", [400.0, 700.0]);
            window.type_text("123");
            window.alt(Key::Num3, "3");
            assert_eq!(window.app.mode, "graphing", "Alt+3 opens graphing, as on Windows");
            window.alt(Key::Num2, "2");
            assert_eq!(window.app.mode, "scientific", "Alt+2 returns");
            assert_eq!(window.display(), "123", "the shortcut types nothing");
            window.key(Key::Escape, Modifiers::NONE);
            paste(&mut window, "123");
            assert_eq!(window.display(), "123", "paste still works");
            window.type_text("45");
            assert_eq!(window.display(), "12.345", "digits still work");
        }

        #[test]
        fn nested_parentheses_end_at_zero() {
            let mut window = Window::open("scientific", [400.0, 700.0]);
            window.type_text("(5+15)-(10*(5-3))");
            // The value of the parenthesis just closed, then the result.
            assert_eq!(window.display(), "20");
            window.key(Key::Enter, Modifiers::NONE);
            assert_eq!(window.display(), "0");
        }

        #[test]
        fn pasted_times_and_divide_signs_calculate() {
            for mode in ["standard", "scientific"] {
                for (text, expected) in [("80×40", "3.200"), ("80÷40", "2"), ("80x40", "3.200"), ("80•40", "3.200"), ("80:40", "2")] {
                    let mut window = Window::open(mode, [400.0, 700.0]);
                    paste(&mut window, text);
                    window.key(Key::Enter, Modifiers::NONE);
                    assert_eq!(window.display(), expected, "{mode} {text}");
                }
            }
        }

        #[test]
        fn no_key_is_lost_right_after_a_mode_switch() {
            let mut window = Window::open("standard", [400.0, 700.0]);
            window.click("bar-modes");
            window.click("scientific");
            window.type_text("5+3=");
            assert_eq!(window.display(), "8");
        }
    }

    #[test]
    fn the_contrast_mode_of_the_system_comes_before_the_chosen_theme() {
        let mut window = Window::open("standard", [400.0, 700.0]);
        let shown = |window: &Window| window.app.applied.clone().map(|a| (a.0, a.2)).expect("a theme");
        window.app.theme = "chunky-90s".into();
        window.send(Vec::new());
        for dark in [true, false] {
            window.app.contrast_probe = if dark { || Some(true) } else { || Some(false) };
            window.send(Vec::new());
            assert_eq!(shown(&window), ("high-contrast".to_string(), dark));
            assert_eq!(window.app.skin.dark, dark);
            assert_eq!(window.app.theme, "chunky-90s", "the choice is kept");
        }
        window.click("bar-settings");
        window.app.overlay = Overlay::None;
        window.app.contrast_probe = || None;
        window.send(Vec::new());
        assert_eq!(shown(&window).0, "chunky-90s");
    }

    #[test]
    fn a_mode_shortcut_types_nothing() {
        let mut window = Window::open("scientific", [400.0, 700.0]);
        window.alt(Key::Num1, "1");
        assert_eq!(window.app.mode, "standard");
        assert_eq!(window.display(), "0");
        window.type_text("30");
        window.alt(Key::Num2, "2");
        assert_eq!(window.display(), "0", "the scientific mode keeps its own number");
        window.type_text("30s");
        assert_eq!(window.display(), "0,5");
        window.alt(Key::Num4, "4");
        assert_eq!(window.display(), "0");
        window.type_text("7");
        assert_eq!(window.display(), "7", "the next typed character counts again");
    }

    #[test]
    fn typing_calculates() {
        let mut window = Window::open("standard", [400.0, 700.0]);
        window.type_text("1234,5*2");
        window.key(Key::Enter, Modifiers::NONE);
        assert_eq!(window.display(), "2.469");
        window.key(Key::Escape, Modifiers::NONE);
        assert_eq!(window.display(), "0");
        window.type_text("9@");
        assert_eq!(window.display(), "3");
        window.key(Key::M, Modifiers::CTRL);
        assert_eq!(window.app.standard.memory().len(), 1);
    }

    #[test]
    fn clicking_calculates_and_enter_means_equals_after_a_click() {
        let mut window = Window::open("standard", [400.0, 700.0]);
        for id in ["key-digit:7", "key-memoryStore", "key-plus", "key-digit:2"] {
            window.click(id);
        }
        window.key(Key::Enter, Modifiers::NONE);
        assert_eq!(window.display(), "9");
        window.click("key-clear");
        for id in ["key-digit:8", "key-multiply", "key-digit:8", "key-equals"] {
            window.click(id);
        }
        assert_eq!(window.display(), "64");
    }

    #[test]
    fn the_scientific_keys_and_the_mode_menu_work() {
        let mut window = Window::open("standard", [400.0, 700.0]);
        window.click("bar-modes");
        window.click("scientific");
        assert_eq!(window.app.mode, "scientific");
        window.type_text("(2+3)*4^2");
        window.key(Key::Enter, Modifiers::NONE);
        assert_eq!(window.display(), "80");
        window.click("key-second");
        window.click("key-clear");
        window.click("key-digit:3");
        window.click("key-cube");
        assert_eq!(window.display(), "27");
        window.click("trigonometry");
        window.click("key-sin");
        assert!(window.app.overlay == Overlay::None, "the menu closes after a choice");
    }

    #[test]
    fn programmer_and_converter_answer_to_keys() {
        let mut window = Window::open("programmer", [400.0, 700.0]);
        window.type_text("255");
        window.key(Key::F5, Modifiers::NONE);
        assert_eq!(window.display(), "FF");
        window.click("key-bitKeypad");
        assert!(window.app.bit_keypad);
        window.key(Key::Num1, Modifiers::CTRL);
        assert_eq!(window.app.mode, "standard");
        let mut converter = Window::open("convert-length", [400.0, 700.0]);
        converter.type_text("12,5");
        assert_eq!(converter.app.converter.converter.view().to.1, "31.75");
        converter.click("convert-backspace");
        assert_eq!(converter.app.converter.converter.view().from.1, "12.");
    }

    #[test]
    fn every_mode_draws_at_the_smallest_and_a_wide_size() {
        let modes: Vec<String> = CALCULATORS.iter().map(|m| m.to_string()).chain(CATEGORIES.iter().map(|c| format!("convert-{}", c.id))).collect();
        for mode in &modes {
            for size in [[320.0, 480.0], [1200.0, 800.0]] {
                let mut window = Window::open(mode, size);
                window.send(Vec::new());
                for id in ["key-digit:0", "key-equals"] {
                    if let Some(response) = window.context.read_response(Id::new(("pwf-button", id))) {
                        assert!(response.rect.bottom() <= size[1] + 0.5 && response.rect.right() <= size[0] + 0.5, "{mode} {size:?}: {id} at {:?}", response.rect);
                        assert!(response.rect.height() >= 18.0, "{mode} {size:?}: {id} is only {} high", response.rect.height());
                    }
                }
            }
        }
    }
}
