//! The windows of the converter, the date calculation, and the graphing mode.

use super::app::App;
use super::skin::{bevel, Form, Kind, Skin};
use super::text::{fill, lookup, Lang};
use super::widgets::{bold, button, fitted, grid, regular, Button};
use calc::converter::{Converter, Side};
use calc::dates::{self, Day, MAX_OFFSET};
use calc::format::{format_entry, Separators, ENGLISH, GERMAN};
use calc::graph::{analyze, compile, grid_step, sample, Axis, Equation};
use eframe::egui::{self, Align2, Color32, Pos2, Rect, Sense, Shape, Stroke, StrokeKind, Ui, UiBuilder, Vec2};
use std::collections::HashMap;

fn separators(lang: Lang) -> Separators {
    if lang == Lang::De {
        GERMAN
    } else {
        ENGLISH
    }
}

// ---------- converter ----------

pub struct ConverterState {
    pub converter: Converter,
}

impl ConverterState {
    pub fn new(american: bool) -> ConverterState {
        ConverterState { converter: Converter::new(american) }
    }
    pub fn set_category(&mut self, id: &str) {
        self.converter.set_category(id);
    }
    /// The result, for the clipboard.
    pub fn copy(&self, plain: Separators) -> String {
        let view = self.converter.view();
        let text = match view.active {
            Side::From => view.to.1,
            Side::To => view.from.1,
        };
        format_entry(&text, plain)
    }

    /// Returns a pressed key.
    pub fn show(&mut self, ui: &mut Ui, area: Rect, lang: Lang, skin: &Skin) -> Option<String> {
        let marks = separators(lang);
        let view = self.converter.view();
        let keypad_height = (area.height() * 0.52).min(area.height() - 250.0).max(170.0);
        let keypad = Rect::from_min_max(Pos2::new(area.left() + 3.0, area.bottom() - keypad_height), area.max - Vec2::splat(3.0));
        let mut top = area.top() + 8.0;
        for (side, (unit, text)) in [(Side::From, &view.from), (Side::To, &view.to)] {
            let value = Rect::from_min_size(Pos2::new(area.left() + 12.0, top), Vec2::new(area.width() - 24.0, 46.0));
            if skin.form == Form::Bevel {
                ui.painter().rect_filled(value, 0.0, skin.field);
                bevel(ui.painter(), value, skin, true);
            }
            let response = ui.interact(value, egui::Id::new(("value", side == Side::From)), Sense::click());
            let active = view.active == side;
            if response.hovered() || response.has_focus() {
                ui.painter().rect_stroke(value, 2.0, Stroke::new(1.0, skin.focus), StrokeKind::Inside);
            }
            let shown = format_entry(text, marks);
            let font = if active { bold(34.0) } else { regular(34.0) };
            fitted(ui.painter(), value.left_center() + Vec2::new(6.0, 0.0), Align2::LEFT_CENTER, &shown, font, skin.text, value.width() - 12.0);
            if response.clicked() {
                self.converter.activate(side);
            }
            let list = Rect::from_min_size(Pos2::new(value.left(), value.bottom() + 4.0), Vec2::new(value.width().min(360.0), 30.0));
            let mut chosen = None;
            ui.scope_builder(UiBuilder::new().max_rect(list), |ui| {
                egui::ComboBox::from_id_salt(("unit", side == Side::From)).width(list.width() - 8.0).selected_text(unit.names[lang.index()]).height(280.0).show_ui(ui, |ui| {
                    for item in view.category.units {
                        if ui.selectable_label(item.id == unit.id, item.names[lang.index()]).clicked() {
                            chosen = Some(item.id);
                        }
                    }
                });
            });
            if let Some(id) = chosen {
                self.converter.set_unit(side, id);
            }
            top = list.bottom() + 12.0;
        }
        if !view.extras.is_empty() && keypad.top() - top > 34.0 {
            let line = view.extras.iter().map(|e| format!("{} {}", format_entry(&e.text, marks), e.unit.short[lang.index()])).collect::<Vec<_>>().join("     ");
            ui.painter().text(Pos2::new(area.left() + 14.0, top), Align2::LEFT_TOP, lookup(lang, "aboutEqual"), regular(13.0), skin.text_muted);
            fitted(ui.painter(), Pos2::new(area.left() + 14.0, top + 18.0), Align2::LEFT_TOP, &line, bold(14.0), skin.text, area.width() - 28.0);
        }
        let decimal = marks.decimal.to_string();
        let negative = view.category.negative;
        let layout = ["", "clearEntry", "backspace", "digit:7", "digit:8", "digit:9", "digit:4", "digit:5", "digit:6", "digit:1", "digit:2", "digit:3", "negate", "digit:0", "decimal"];
        let mut pressed = None;
        let size = (keypad.height() / 5.0 * 0.38).clamp(13.0, 22.0);
        for (cell, key) in grid(keypad, 3, 5, 2.0).into_iter().zip(layout) {
            if key.is_empty() || (key == "negate" && !negative) {
                continue;
            }
            let label = match key {
                "clearEntry" => "CE".to_string(),
                "backspace" => "⌫".to_string(),
                "negate" => "+/−".to_string(),
                "decimal" => decimal.clone(),
                digit => digit[6..].to_string(),
            };
            let kind = if key.starts_with("digit:") || key == "decimal" || key == "negate" { Kind::Digit } else { Kind::Function };
            let id = format!("convert-{key}");
            let mut spec = Button::new(&id, &label, kind);
            spec.size = size;
            if button(ui, skin, cell, spec) {
                pressed = Some(key.to_string());
            }
        }
        pressed
    }
}

// ---------- date calculation ----------

#[derive(Default)]
struct DateField {
    day: Option<Day>,
    text: String,
    /// The language the text was written in.
    written: Option<Lang>,
}

fn today() -> Day {
    let seconds = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    // The day in universal time; the web version uses the local day.
    Day((seconds / 86_400) as i64)
}

fn write_day(day: Day, lang: Lang) -> String {
    let (y, m, d) = day.ymd();
    if lang == Lang::De {
        format!("{d:02}.{m:02}.{y:04}")
    } else {
        format!("{m:02}/{d:02}/{y:04}")
    }
}

fn read_day(text: &str, lang: Lang) -> Option<Day> {
    let parts: Vec<u32> = text.trim().split(['.', '/', '-']).map(|p| p.trim().parse().ok()).collect::<Option<_>>()?;
    let [a, b, c] = parts[..] else { return None };
    if a > 31 {
        return Day::checked(a as i64, b, c);
    }
    let (day, month) = if lang == Lang::De { (a, b) } else { (b, a) };
    Day::checked(c as i64, month, day)
}

const MONTHS: [[&str; 12]; 2] = [
    ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"],
    ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
];
const WEEKDAYS: [[&str; 7]; 2] = [
    ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"],
    ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
];

fn long_day(day: Day, lang: Lang) -> String {
    let (y, m, d) = day.ymd();
    let weekday = WEEKDAYS[lang.index()][day.weekday() as usize];
    let month = MONTHS[lang.index()][m as usize - 1];
    if lang == Lang::De {
        format!("{weekday}, {d}. {month} {y}")
    } else {
        format!("{weekday}, {month} {d}, {y}")
    }
}

pub struct DateState {
    adding: bool,
    subtract: bool,
    from: DateField,
    to: DateField,
    start: DateField,
    offsets: [i64; 3],
    /// Which field has its calendar open, and the month it shows.
    calendar: Option<(u8, i64, u32)>,
}

impl Default for DateState {
    fn default() -> DateState {
        let field = || DateField { day: Some(today()), text: String::new(), written: None };
        DateState { adding: false, subtract: false, from: field(), to: field(), start: field(), offsets: [0; 3], calendar: None }
    }
}

impl DateState {
    pub fn new() -> DateState {
        DateState::default()
    }

    /// (main line, second line)
    fn result(&self, lang: Lang) -> (String, String) {
        let t = |key: &str| lookup(lang, key);
        if self.adding {
            let found = self.start.day.and_then(|day| dates::shift(day, self.offsets[0], self.offsets[1], self.offsets[2], self.subtract));
            return (found.map_or_else(|| t("dateOutOfRange").to_string(), |d| long_day(d, lang)), String::new());
        }
        let (Some(a), Some(b)) = (self.from.day, self.to.day) else { return (t("dateOutOfRange").to_string(), String::new()) };
        let found = dates::difference(a, b);
        if found.total == 0 {
            return (t("sameDates").to_string(), String::new());
        }
        let parts: Vec<String> = [(found.years, "years"), (found.months, "months"), (found.weeks, "weeks"), (found.days, "days")]
            .iter()
            .filter(|(count, _)| *count > 0)
            .map(|(count, unit)| format!("{count} {}", t(&format!("{}_{unit}", if *count == 1 { "one" } else { "many" }))))
            .collect();
        let joined = match parts.split_last() {
            Some((last, rest)) if !rest.is_empty() => format!("{} {} {last}", rest.join(", "), if lang == Lang::De { "und" } else { "and" }),
            _ => parts.join(""),
        };
        let total = if found.years + found.months + found.weeks > 0 {
            let number = calc::format::format_integer(found.total as u64, 10, 64, separators(lang));
            format!("{number} {}", t(if found.total == 1 { "one_days" } else { "many_days" }))
        } else {
            String::new()
        };
        (joined, total)
    }

    pub fn result_text(&self, app: &App) -> String {
        self.result(app.language()).0
    }

    fn field(ui: &mut Ui, field: &mut DateField, id: u8, label: &str, lang: Lang, calendar: &mut Option<(u8, i64, u32)>) {
        ui.label(label);
        if field.written != Some(lang) {
            field.text = field.day.map(|d| write_day(d, lang)).unwrap_or_default();
            field.written = Some(lang);
        }
        ui.horizontal(|ui| {
            let width = (ui.available_width() - 44.0).min(260.0);
            let edit = ui.add(egui::TextEdit::singleline(&mut field.text).id_salt(("date", id)).desired_width(width).hint_text(lookup(lang, "dateFormat")));
            if edit.changed() {
                field.day = read_day(&field.text, lang);
            }
            if field.day.is_none() {
                ui.colored_label(ui.visuals().error_fg_color, "!").on_hover_text(lookup(lang, "dateOutOfRange"));
            }
            if ui.button("▦").on_hover_text(lookup(lang, "calendar")).clicked() {
                let (y, m, _) = field.day.unwrap_or_else(today).ymd();
                *calendar = if calendar.is_some_and(|c| c.0 == id) { None } else { Some((id, y, m)) };
            }
        });
        if let Some((open, year, month)) = *calendar {
            if open == id {
                Self::calendar(ui, field, lang, calendar, year, month);
            }
        }
    }

    fn calendar(ui: &mut Ui, field: &mut DateField, lang: Lang, calendar: &mut Option<(u8, i64, u32)>, year: i64, month: u32) {
        let id = calendar.map(|c| c.0).unwrap_or(0);
        egui::Frame::group(ui.style()).show(ui, |ui| {
            ui.set_width(7.0 * 34.0);
            ui.horizontal(|ui| {
                let step = |count: i64| {
                    let (y, m, _) = Day::from_ymd(year, month, 1).add_months(count).ymd();
                    Some((id, y.clamp(1601, 9999), m))
                };
                if ui.button("‹‹").clicked() {
                    *calendar = step(-12);
                }
                if ui.button("‹").on_hover_text(lookup(lang, "previousMonth")).clicked() {
                    *calendar = step(-1);
                }
                ui.label(format!("{} {year}", MONTHS[lang.index()][month as usize - 1]));
                if ui.button("›").on_hover_text(lookup(lang, "nextMonth")).clicked() {
                    *calendar = step(1);
                }
                if ui.button("››").clicked() {
                    *calendar = step(12);
                }
            });
            egui::Grid::new(("calendar", id)).spacing(Vec2::splat(2.0)).show(ui, |ui| {
                for name in WEEKDAYS[lang.index()] {
                    ui.small(&name[..2]);
                }
                ui.end_row();
                let first = Day::from_ymd(year, month, 1);
                for _ in 0..first.weekday() {
                    ui.label("");
                }
                for number in 1..=dates::days_in_month(year, month) {
                    let day = Day::from_ymd(year, month, number);
                    if ui.add_sized([30.0, 24.0], egui::Button::new(number.to_string()).selected(field.day == Some(day))).clicked() && day.in_range() {
                        field.day = Some(day);
                        field.text = write_day(day, lang);
                        *calendar = None;
                    }
                    if day.weekday() == 6 {
                        ui.end_row();
                    }
                }
            });
        });
    }

    pub fn show(&mut self, ui: &mut Ui, area: Rect, app: &App, skin: &Skin) {
        let lang = app.language();
        let t = |key: &str| lookup(lang, key);
        let content = area.shrink2(Vec2::new(14.0, 10.0));
        ui.scope_builder(UiBuilder::new().max_rect(content), |ui| {
            egui::ScrollArea::vertical().id_salt("date").show(ui, |ui| {
                ui.set_width(content.width().min(420.0));
                ui.label(t("dateMode"));
                let names = [t("dateDifference"), t("dateShift")];
                egui::ComboBox::from_id_salt("date-mode").width(ui.available_width() - 16.0).selected_text(names[usize::from(self.adding)]).show_ui(ui, |ui| {
                    for (index, name) in names.iter().enumerate() {
                        if ui.selectable_label(usize::from(self.adding) == index, *name).clicked() {
                            self.adding = index == 1;
                            self.calendar = None;
                        }
                    }
                });
                ui.add_space(8.0);
                if self.adding {
                    Self::field(ui, &mut self.start, 3, t("dateFrom"), lang, &mut self.calendar);
                    ui.add_space(6.0);
                    ui.horizontal(|ui| {
                        ui.radio_value(&mut self.subtract, false, t("dateAdd"));
                        ui.radio_value(&mut self.subtract, true, t("dateSubtract"));
                    });
                    ui.add_space(6.0);
                    ui.horizontal(|ui| {
                        for (index, key) in ["label_years", "label_months", "label_days"].iter().enumerate() {
                            ui.vertical(|ui| {
                                ui.label(t(key));
                                ui.add(egui::DragValue::new(&mut self.offsets[index]).range(0..=MAX_OFFSET).speed(0.2));
                            });
                            ui.add_space(14.0);
                        }
                    });
                } else {
                    Self::field(ui, &mut self.from, 1, t("dateFrom"), lang, &mut self.calendar);
                    ui.add_space(6.0);
                    Self::field(ui, &mut self.to, 2, t("dateTo"), lang, &mut self.calendar);
                }
                ui.add_space(14.0);
                ui.label(egui::RichText::new(t("dateResult")).color(skin.text_muted));
                let (main, second) = self.result(lang);
                ui.label(egui::RichText::new(main).font(bold(22.0)).color(skin.text));
                if !second.is_empty() {
                    ui.label(second);
                }
            });
        });
    }
}

// ---------- graphing ----------

const COLORS: [Color32; 6] = [
    Color32::from_rgb(0x2f, 0x7d, 0xe1),
    Color32::from_rgb(0xd9, 0x48, 0x0f),
    Color32::from_rgb(0x2b, 0x8a, 0x3e),
    Color32::from_rgb(0x9c, 0x36, 0xb5),
    Color32::from_rgb(0xb0, 0x89, 0x00),
    Color32::from_rgb(0x0b, 0x87, 0x94),
];
/// (dash, gap) per color, so curves differ without color too.
const DASHES: [Option<(f32, f32)>; 6] = [None, Some((9.0, 4.0)), Some((3.0, 3.0)), Some((14.0, 4.0)), Some((6.0, 2.0)), Some((2.0, 6.0))];

struct Row {
    color: usize,
    text: String,
    compiled: Option<Equation>,
    message: String,
    checked: Option<(String, Lang)>,
}

impl Row {
    fn new(color: usize, text: &str) -> Row {
        Row { color, text: text.into(), compiled: None, message: String::new(), checked: None }
    }
    fn check(&mut self, lang: Lang) {
        let key = (self.text.clone(), lang);
        if self.checked.as_ref() == Some(&key) {
            return;
        }
        self.checked = Some(key);
        self.message.clear();
        match compile(&self.text) {
            Ok(equation) => self.compiled = Some(equation),
            Err(error) => {
                self.compiled = None;
                if error.code != "empty" {
                    self.message = fill(lookup(lang, &format!("graphError_{}", error.code)), &[("name", &error.at)]);
                }
            }
        }
    }
}

pub struct GraphState {
    rows: Vec<Row>,
    values: HashMap<char, f64>,
    center: (f64, f64),
    span: f64,
}

impl Default for GraphState {
    fn default() -> GraphState {
        GraphState { rows: vec![Row::new(0, "y = x^2 - 4")], values: HashMap::new(), center: (0.0, 0.0), span: 10.0 }
    }
}

/// Up to six significant digits, with the language's decimal sign.
fn number(value: f64, lang: Lang) -> String {
    let value = if value == 0.0 { 0.0 } else { value };
    let digits = if value == 0.0 { 0 } else { (5 - value.abs().log10().floor() as i32).clamp(0, 12) as usize };
    let mut text = format!("{value:.digits$}");
    if text.contains('.') {
        text = text.trim_end_matches('0').trim_end_matches('.').to_string();
    }
    if lang == Lang::De {
        text = text.replace('.', ",");
    }
    text
}

impl GraphState {
    pub fn new() -> GraphState {
        GraphState::default()
    }

    fn zoom(&mut self, factor: f64, anchor: Option<(f64, f64)>) {
        let next = (self.span * factor).clamp(1e-6, 1e7);
        if let Some((x, y)) = anchor {
            // The point under the pointer stays where it is.
            let ratio = next / self.span;
            self.center = (x + (self.center.0 - x) * ratio, y + (self.center.1 - y) * ratio);
        }
        self.span = next;
    }

    fn plot(&mut self, ui: &mut Ui, rect: Rect, lang: Lang, skin: &Skin) {
        let response = ui.interact(rect, egui::Id::new("plot"), Sense::click_and_drag());
        let unit = rect.width() as f64 / (2.0 * self.span);
        if response.dragged() {
            let delta = response.drag_delta();
            self.center.0 -= delta.x as f64 / unit;
            self.center.1 += delta.y as f64 / unit;
        }
        let left = self.center.0 - self.span;
        let right = self.center.0 + self.span;
        let half = rect.height() as f64 / unit / 2.0;
        let (bottom, top) = (self.center.1 - half, self.center.1 + half);
        let to_screen = |x: f64, y: f64| {
            // Far points are pulled in, which keeps the drawing accurate.
            let px = rect.left() as f64 + (x - left) * unit;
            let py = rect.top() as f64 + (top - y) * unit;
            Pos2::new(px.clamp(-4000.0, 8000.0) as f32, py.clamp(-4000.0, 8000.0) as f32)
        };
        let painter = ui.painter().with_clip_rect(rect);
        painter.rect_filled(rect, 0.0, skin.field);
        let step = grid_step(2.0 * self.span, (rect.width() as f64 / 60.0).max(4.0));
        let faint = Stroke::new(1.0, skin.border.gamma_multiply(0.5));
        let axis = Stroke::new(1.2, skin.text);
        let origin = to_screen(0.0, 0.0);
        let label_y = origin.y.clamp(rect.top() + 2.0, rect.bottom() - 16.0);
        let label_x = origin.x.clamp(rect.left() + 3.0, rect.right() - 40.0);
        let mut k = (left / step).ceil();
        while k <= (right / step).floor() {
            let x = to_screen(k * step, 0.0).x;
            painter.vline(x, rect.y_range(), if k == 0.0 { axis } else { faint });
            if k != 0.0 {
                painter.text(Pos2::new(x + 2.0, label_y + 2.0), Align2::LEFT_TOP, number(k * step, lang), regular(11.0), skin.text_muted);
            }
            k += 1.0;
        }
        let mut k = (bottom / step).ceil();
        while k <= (top / step).floor() {
            let y = to_screen(0.0, k * step).y;
            painter.hline(rect.x_range(), y, if k == 0.0 { axis } else { faint });
            if k != 0.0 {
                painter.text(Pos2::new(label_x + 3.0, y - 1.0), Align2::LEFT_BOTTOM, number(k * step, lang), regular(11.0), skin.text_muted);
            }
            k += 1.0;
        }
        let pointer = response.hover_pos();
        let mut nearest: Option<(f32, Pos2, (f64, f64), usize, usize)> = None;
        for (index, row) in self.rows.iter().enumerate() {
            let Some(equation) = &row.compiled else { continue };
            let f = |input: f64| equation.evaluate(input, &self.values);
            let upright = equation.axis == Axis::Y;
            let (from, to, pixels) = if upright { (left, right, rect.width()) } else { (bottom, top, rect.height()) };
            let range = if upright { (bottom, top) } else { (left, right) };
            let point = |input: f64, output: f64| if upright { to_screen(input, output) } else { to_screen(output, input) };
            let stroke = Stroke::new(2.2, COLORS[row.color]);
            for segment in sample(&f, from, to, pixels.ceil() as usize, range) {
                let line: Vec<Pos2> = segment.iter().map(|&(a, b)| point(a, b)).collect();
                match DASHES[row.color] {
                    None => {
                        painter.add(Shape::line(line, stroke));
                    }
                    Some((dash, gap)) => {
                        painter.extend(Shape::dashed_line(&line, stroke, dash, gap));
                    }
                }
            }
            if let Some(pointer) = pointer {
                let at = (left + (pointer.x - rect.left()) as f64 / unit, top - (pointer.y - rect.top()) as f64 / unit);
                let input = if upright { at.0 } else { at.1 };
                let output = f(input);
                if output.is_finite() {
                    let screen = point(input, output);
                    let distance = screen.distance(pointer);
                    if distance < 40.0 && nearest.is_none_or(|n| distance < n.0) {
                        let values = if upright { (input, output) } else { (output, input) };
                        nearest = Some((distance, screen, values, index, row.color));
                    }
                }
            }
        }
        if let Some((_, screen, (x, y), index, color)) = nearest {
            painter.circle(screen, 5.0, COLORS[color], Stroke::new(1.0, skin.text));
            let text = fill(lookup(lang, "graphPoint"), &[("number", &(index + 1).to_string()), ("x", &number(x, lang)), ("y", &number(y, lang))]);
            let galley = painter.layout_no_wrap(text, bold(13.0), skin.text);
            let corner = Pos2::new(rect.left() + 8.0, rect.bottom() - galley.size().y - 8.0);
            painter.rect_filled(Rect::from_min_size(corner, galley.size()).expand(3.0), 3.0, skin.field);
            painter.galley(corner, galley, skin.text);
        }
        painter.rect_stroke(rect, 0.0, Stroke::new(1.0, skin.border), StrokeKind::Inside);
        if skin.form == Form::Bevel {
            bevel(&painter, rect, skin, true);
        }
        // Wheel and pinch zoom around the pointer; keys work on the focused plot.
        if let Some(pointer) = pointer {
            let (scroll, pinch) = ui.input(|i| (i.smooth_scroll_delta().y, i.zoom_delta()));
            let at = (left + (pointer.x - rect.left()) as f64 / unit, top - (pointer.y - rect.top()) as f64 / unit);
            if scroll != 0.0 {
                self.zoom((-scroll as f64 * 0.0025).exp(), Some(at));
            }
            if pinch != 1.0 {
                self.zoom(1.0 / pinch as f64, Some(at));
            }
        }
        if response.clicked() {
            response.request_focus();
        }
        if response.has_focus() {
            let step = self.span / 5.0;
            ui.input(|i| {
                if i.key_pressed(egui::Key::ArrowLeft) {
                    self.center.0 -= step;
                }
                if i.key_pressed(egui::Key::ArrowRight) {
                    self.center.0 += step;
                }
                if i.key_pressed(egui::Key::ArrowUp) {
                    self.center.1 += step;
                }
                if i.key_pressed(egui::Key::ArrowDown) {
                    self.center.1 -= step;
                }
            });
            let (closer, farther, home) = ui.input(|i| {
                (i.key_pressed(egui::Key::Plus), i.key_pressed(egui::Key::Minus), i.key_pressed(egui::Key::Num0))
            });
            if closer {
                self.zoom(0.8, None);
            }
            if farther {
                self.zoom(1.25, None);
            }
            if home {
                self.center = (0.0, 0.0);
                self.span = 10.0;
            }
        }
        response.widget_info(|| egui::WidgetInfo::labeled(egui::WidgetType::Other, true, lookup(lang, "graphCanvas")));
        for (index, (key, label)) in [("zoomIn", "+"), ("zoomOut", "−"), ("zoomReset", "⌂")].iter().enumerate() {
            let cell = Rect::from_min_size(Pos2::new(rect.right() - 44.0, rect.top() + 8.0 + index as f32 * 40.0), Vec2::splat(36.0));
            let mut spec = Button::new(key, label, Kind::Function);
            spec.name = lookup(lang, key);
            if button(ui, skin, cell, spec) {
                match index {
                    0 => self.zoom(0.7, None),
                    1 => self.zoom(1.0 / 0.7, None),
                    _ => {
                        self.center = (0.0, 0.0);
                        self.span = 10.0;
                    }
                }
            }
        }
    }

    fn side(&mut self, ui: &mut Ui, lang: Lang, skin: &Skin, visible: (f64, f64, f64, f64)) {
        let t = |key: &str| lookup(lang, key);
        let mut remove = None;
        for (index, row) in self.rows.iter_mut().enumerate() {
            row.check(lang);
            ui.horizontal(|ui| {
                let (swatch, _) = ui.allocate_exact_size(Vec2::new(22.0, 24.0), Sense::hover());
                let line = [swatch.left_center(), swatch.right_center()];
                match DASHES[row.color] {
                    None => {
                        ui.painter().line_segment(line, Stroke::new(4.0, COLORS[row.color]));
                    }
                    Some((dash, gap)) => {
                        ui.painter().extend(Shape::dashed_line(&line, Stroke::new(4.0, COLORS[row.color]), dash.min(8.0), gap.min(4.0)));
                    }
                }
                let width = ui.available_width() - 42.0;
                ui.add(egui::TextEdit::singleline(&mut row.text).id_salt(("equation", row.color)).desired_width(width).char_limit(300).hint_text("y = x^2 - 4"))
                    .on_hover_text(fill(t("graphEquationNumber"), &[("number", &(index + 1).to_string())]));
                if ui.button("×").on_hover_text(fill(t("graphRemove"), &[("number", &(index + 1).to_string())])).clicked() {
                    remove = Some(index);
                }
            });
            row.check(lang);
            if !row.message.is_empty() {
                ui.colored_label(skin.danger, &row.message);
            }
        }
        if let Some(index) = remove {
            self.rows.remove(index);
            if self.rows.is_empty() {
                self.rows.push(Row::new(0, ""));
            }
        }
        if ui.add_enabled(self.rows.len() < COLORS.len(), egui::Button::new(t("graphAdd"))).clicked() {
            let color = (0..COLORS.len()).find(|c| self.rows.iter().all(|r| r.color != *c)).unwrap_or(0);
            self.rows.push(Row::new(color, ""));
        }
        ui.small(t("graphHelp"));
        let mut names: Vec<char> = self.rows.iter().filter_map(|r| r.compiled.as_ref()).flat_map(|e| e.parameters.clone()).collect();
        names.sort_unstable();
        names.dedup();
        for name in names {
            let value = self.values.entry(name).or_insert(1.0);
            ui.add(egui::Slider::new(value, -10.0..=10.0).step_by(0.1).text(name.to_string()));
        }
        ui.add_space(6.0);
        ui.heading(t("graphFeatures"));
        let (left, right, bottom, top) = visible;
        for (index, row) in self.rows.iter().enumerate() {
            let Some(equation) = &row.compiled else { continue };
            ui.label(egui::RichText::new(fill(t("graphEquationNumber"), &[("number", &(index + 1).to_string())])).font(bold(14.0)));
            if equation.axis == Axis::X {
                ui.small(t("graphSideways"));
                continue;
            }
            let _ = (bottom, top);
            let found = analyze(&|x| equation.evaluate(x, &self.values), left, right);
            let points = |list: &[(f64, f64)]| list.iter().map(|p| format!("({} | {})", number(p.0, lang), number(p.1, lang))).collect::<Vec<_>>().join(", ");
            let zeros = if found.zeros.is_empty() { t("graphNone").to_string() } else { found.zeros.iter().map(|p| number(p.0, lang)).collect::<Vec<_>>().join("; ") };
            ui.small(format!("{}: {zeros}", t("graphZeros")));
            if let Some(value) = found.y_intercept {
                ui.small(format!("{}: {}", t("graphIntercept"), number(value, lang)));
            }
            if !found.minima.is_empty() {
                ui.small(format!("{}: {}", t("graphMinima"), points(&found.minima)));
            }
            if !found.maxima.is_empty() {
                ui.small(format!("{}: {}", t("graphMaxima"), points(&found.maxima)));
            }
        }
    }

    pub fn show(&mut self, ui: &mut Ui, area: Rect, lang: Lang, skin: &Skin) {
        for row in &mut self.rows {
            row.check(lang);
        }
        let wide = area.width() >= 640.0;
        let (plot, side) = if wide {
            let width = (area.width() * 0.36).clamp(250.0, 360.0);
            (Rect::from_min_max(area.min, Pos2::new(area.right() - width, area.bottom())), Rect::from_min_max(Pos2::new(area.right() - width, area.top()), area.max))
        } else {
            let height = area.height() * 0.58;
            (Rect::from_min_size(area.min, Vec2::new(area.width(), height)), Rect::from_min_max(Pos2::new(area.left(), area.top() + height), area.max))
        };
        let plot = plot.shrink(4.0);
        self.plot(ui, plot, lang, skin);
        let unit = plot.width() as f64 / (2.0 * self.span);
        let half = plot.height() as f64 / unit / 2.0;
        let visible = (self.center.0 - self.span, self.center.0 + self.span, self.center.1 - half, self.center.1 + half);
        let content = side.shrink2(Vec2::new(8.0, 4.0));
        ui.scope_builder(UiBuilder::new().max_rect(content), |ui| {
            ui.set_clip_rect(content);
            egui::ScrollArea::vertical().id_salt("graph-side").auto_shrink([false, false]).show(ui, |ui| self.side(ui, lang, skin, visible));
        });
    }
}
