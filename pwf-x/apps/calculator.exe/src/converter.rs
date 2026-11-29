//! The unit converter, a port of `converter.js`. Like the original it computes
//! with floating-point numbers, and it rounds the way the web version does.

pub use crate::units_data::{Category, Unit, CATEGORIES};

const MAX_DIGITS: usize = 15;
const OPTIMAL_DIGITS: i64 = 7;
const EXTRA_RESULTS: usize = 2;
const FIVE_NINTHS: f64 = 0.555_555_555_555_555_6;

pub fn convert(category: &Category, from: &Unit, to: &Unit, value: f64) -> f64 {
    if from.id == to.id {
        return value;
    }
    if category.id == "temperature" {
        return match (from.id, to.id) {
            ("degrees-celsius", "degrees-fahrenheit") => value * 1.8 + 32.0,
            ("degrees-celsius", _) => value + 273.15,
            ("degrees-fahrenheit", "degrees-celsius") => (value - 32.0) * FIVE_NINTHS,
            ("degrees-fahrenheit", _) => (value + 459.67) * FIVE_NINTHS,
            (_, "degrees-celsius") => value - 273.15,
            _ => value * 1.8 - 459.67,
        };
    }
    value * (from.factor / to.factor)
}

/// The exact decimal expansion of a number without its sign: digits and the
/// position of the point.
fn expansion(value: f64) -> (Vec<u8>, usize) {
    // 1080 places hold every f64 exactly.
    let text = format!("{:.1080}", value.abs());
    let point = text.find('.').unwrap_or(text.len());
    (text.bytes().filter(|b| *b != b'.').map(|b| b - b'0').collect(), point)
}

/// Rounds the digit list after `keep` digits, halves up, as JavaScript does.
fn round_at(digits: &[u8], keep: usize) -> (Vec<u8>, bool) {
    let mut out: Vec<u8> = digits[..keep].to_vec();
    if digits.get(keep).copied().unwrap_or(0) >= 5 {
        let mut index = out.len();
        loop {
            if index == 0 {
                out.insert(0, 1);
                return (out, true);
            }
            index -= 1;
            if out[index] == 9 {
                out[index] = 0;
            } else {
                out[index] += 1;
                break;
            }
        }
    }
    (out, false)
}

/// `Number.prototype.toFixed`.
pub fn to_fixed(value: f64, places: usize) -> String {
    if value.abs() >= 1e21 {
        return format!("{value:e}").replacen('e', "e+", 1);
    }
    let (digits, point) = expansion(value);
    let (out, grew) = round_at(&digits, point + places);
    let point = point + usize::from(grew);
    let mut text: String = out.iter().map(|d| char::from(b'0' + d)).collect();
    if places > 0 {
        text.insert(point, '.');
    }
    // JavaScript keeps the sign even when the digits round to zero.
    if value < 0.0 {
        text.insert(0, '-');
    }
    text
}

/// `Number.prototype.toExponential`.
fn to_exponential(value: f64, places: usize) -> String {
    let (digits, point) = expansion(value);
    let Some(first) = digits.iter().position(|d| *d != 0) else { return "0e+0".into() };
    let mut exponent = point as i64 - 1 - first as i64;
    let (mut out, grew) = round_at(&digits[first..], places + 1);
    if grew {
        out.pop();
        exponent += 1;
    }
    let mut text: String = out.iter().map(|d| char::from(b'0' + d)).collect();
    if places > 0 {
        text.insert(1, '.');
    }
    let sign = if value < 0.0 { "-" } else { "" };
    format!("{sign}{text}e{}{}", if exponent < 0 { '-' } else { '+' }, exponent.abs())
}

fn trim(text: String) -> String {
    if text.contains('.') {
        text.trim_end_matches('0').trim_end_matches('.').to_string()
    } else {
        text
    }
}
fn rounded(value: f64, places: usize) -> String {
    trim(to_fixed(value, places.min(100)))
}
fn whole_digits(value: f64) -> i64 {
    if value.abs() < 1.0 {
        1
    } else {
        value.abs().log10().floor() as i64 + 1
    }
}
fn typed_digits(text: &str) -> usize {
    text.chars().filter(|c| !matches!(c, '-' | '.')).count()
}

/// The result as text with "." as separator; `typed` is what was entered.
pub fn format_result(value: f64, typed: &str) -> String {
    if !value.is_finite() {
        return "0".into();
    }
    if whole_digits(value) > MAX_DIGITS as i64 || (value != 0.0 && value.abs() < 1e-14) {
        let text = to_exponential(value, 6);
        let at = text.find('e').unwrap_or(text.len());
        let (mantissa, power) = text.split_at(at);
        let mantissa = mantissa.trim_end_matches('0').trim_end_matches('.');
        return format!("{mantissa}{power}");
    }
    if value != 0.0 && value.abs() < 1e-6 {
        return rounded(value, MAX_DIGITS);
    }
    let digits = OPTIMAL_DIGITS.max((MAX_DIGITS.min(typed_digits(typed))) as i64);
    rounded(value, (digits - whole_digits(value)).max(0) as usize)
}

pub struct Extra {
    pub unit: &'static Unit,
    pub value: f64,
    pub text: String,
}

fn closeness(value: f64) -> f64 {
    let size = value.abs();
    if size == 0.0 {
        f64::from_bits(1).log10()
    } else {
        size.log10()
    }
}

fn extras(category: &'static Category, from: &Unit, to: &Unit, value: f64) -> Vec<Extra> {
    let mut others: Vec<(&'static Unit, f64)> = category
        .units
        .iter()
        .filter(|u| u.id != from.id && u.id != to.id)
        .map(|u| (u, convert(category, from, u, value)))
        .collect();
    others.sort_by(|a, b| {
        let (x, y) = (closeness(a.1), closeness(b.1));
        x.abs().total_cmp(&y.abs()).then(y.total_cmp(&x))
    });
    let others: Vec<Extra> = others
        .into_iter()
        .map(|(unit, value)| {
            let size = value.abs();
            let places = if size < 100.0 { 2 } else if size < 1000.0 { 1 } else { 0 };
            Extra { unit, value, text: rounded(value, places) }
        })
        .collect();
    let not_zero = |text: &str| text.parse::<f64>().map(|v| v != 0.0).unwrap_or(true);
    let mut serious = Vec::new();
    let mut fun = None;
    for item in others {
        if item.unit.whimsical {
            if fun.is_none() && not_zero(&item.text) {
                fun = Some(item);
            }
        } else if serious.len() < EXTRA_RESULTS && (not_zero(&item.text) || category.negative) {
            serious.push(item);
        }
    }
    serious.extend(fun);
    serious
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Side {
    From,
    To,
}

impl Side {
    pub fn other(self) -> Side {
        match self {
            Side::From => Side::To,
            Side::To => Side::From,
        }
    }
    fn index(self) -> usize {
        match self {
            Side::From => 0,
            Side::To => 1,
        }
    }
}

pub struct View {
    pub category: &'static Category,
    pub active: Side,
    pub from: (&'static Unit, String),
    pub to: (&'static Unit, String),
    pub extras: Vec<Extra>,
}

pub struct Converter {
    american: bool,
    category: usize,
    /// The chosen units of every category.
    chosen: Vec<[usize; 2]>,
    active: Side,
    entry: String,
    fresh: bool,
}

impl Converter {
    pub fn new(american: bool) -> Converter {
        let region = if american { "us" } else { "metric" };
        let chosen = CATEGORIES
            .iter()
            .map(|c| {
                let pick = |from: bool, fallback: usize| {
                    c.units
                        .iter()
                        .position(|u| if from { u.from } else { u.to }.contains(&region))
                        .unwrap_or(fallback)
                };
                [pick(true, 0), pick(false, usize::from(c.units.len() > 1))]
            })
            .collect();
        Converter { american, category: 0, chosen, active: Side::From, entry: "0".into(), fresh: true }
    }
    pub fn american(&self) -> bool {
        self.american
    }
    pub fn category(&self) -> &'static Category {
        &CATEGORIES[self.category]
    }
    pub fn set_category(&mut self, id: &str) {
        let Some(index) = CATEGORIES.iter().position(|c| c.id == id) else { return };
        self.category = index;
        self.active = Side::From;
        self.entry = "0".into();
        self.fresh = true;
    }
    pub fn unit(&self, side: Side) -> &'static Unit {
        &self.category().units[self.chosen[self.category][side.index()]]
    }
    pub fn set_unit(&mut self, side: Side, id: &str) {
        if let Some(index) = self.category().units.iter().position(|u| u.id == id) {
            self.chosen[self.category][side.index()] = index;
        }
    }
    fn number(&self) -> f64 {
        self.entry.trim_end_matches('.').parse().unwrap_or(0.0)
    }
    fn result(&self) -> f64 {
        convert(self.category(), self.unit(self.active), self.unit(self.active.other()), self.number())
    }
    /// Type into the other side; it starts with the value it shows.
    pub fn activate(&mut self, side: Side) {
        if side == self.active {
            return;
        }
        self.entry = format_result(self.result(), &self.entry);
        self.active = side;
        self.fresh = true;
    }
    fn start(&mut self) {
        if self.fresh {
            self.entry = "0".into();
            self.fresh = false;
        }
    }
    pub fn press(&mut self, key: &str) {
        if let Some(figure) = key.strip_prefix("digit:") {
            let Some(figure) = figure.chars().next().filter(char::is_ascii_digit) else { return };
            self.start();
            if self.entry == "0" {
                self.entry = figure.to_string();
            } else if self.entry == "-0" {
                self.entry = format!("-{figure}");
            } else if typed_digits(&self.entry) < MAX_DIGITS {
                self.entry.push(figure);
            }
            return;
        }
        match key {
            "decimal" => {
                self.start();
                if !self.entry.contains('.') {
                    self.entry.push('.');
                }
            }
            "negate" => {
                if self.category().negative && self.entry != "0" {
                    self.entry = match self.entry.strip_prefix('-') {
                        Some(rest) => rest.to_string(),
                        None => format!("-{}", self.entry),
                    };
                    self.fresh = false;
                }
            }
            "backspace" => {
                if !self.fresh {
                    self.entry.pop();
                    if matches!(self.entry.as_str(), "" | "-" | "-0") {
                        self.entry = "0".into();
                    }
                }
            }
            "clear" | "clearEntry" => {
                self.entry = "0".into();
                self.fresh = true;
            }
            _ => {}
        }
    }
    pub fn paste(&mut self, text: &str) -> bool {
        let body = text.strip_prefix('-').unwrap_or(text);
        let (whole, fraction) = body.split_once('.').map_or((body, None), |(w, f)| (w, Some(f)));
        let digits = |t: &str| !t.is_empty() && t.bytes().all(|b| b.is_ascii_digit());
        if !digits(whole) || !fraction.is_none_or(digits) || typed_digits(text) > MAX_DIGITS {
            return false;
        }
        if text.starts_with('-') && !self.category().negative {
            return false;
        }
        self.entry = text.to_string();
        self.fresh = false;
        true
    }
    pub fn view(&self) -> View {
        let value = self.result();
        let shown = format_result(value, &self.entry);
        let (from, to) = match self.active {
            Side::From => (self.entry.clone(), shown),
            Side::To => (shown, self.entry.clone()),
        };
        let list = if self.number() == 0.0 && !self.category().negative {
            Vec::new()
        } else {
            extras(self.category(), self.unit(self.active), self.unit(self.active.other()), self.number())
        };
        View {
            category: self.category(),
            active: self.active,
            from: (self.unit(Side::From), from),
            to: (self.unit(Side::To), to),
            extras: list,
        }
    }
}
