//! What the three calculators have in common. Keys carry the same names as in
//! the web version (`actions.js`), so both can be given the same key presses.

use crate::functions::Angle;
use crate::rational::{CalcError, Rational};

#[derive(Clone, Debug)]
pub enum Value {
    Number(Rational),
    /// An unsigned bit pattern of the programmer mode.
    Bits(u64),
}

#[derive(Clone, Debug)]
pub enum Token {
    Num(Value),
    Op(&'static str),
    Fn { name: String, arg: Box<Token>, unit: Option<Angle> },
    Group(Vec<Token>),
    Paren,
    Equals,
}

#[derive(Clone, Debug)]
pub struct HistoryItem {
    pub expression: Vec<Token>,
    pub result: Value,
}

/// How numbers are written in the current state of a calculator.
#[derive(Clone, Copy, Debug)]
pub struct Style {
    pub precision: usize,
    pub exponential: bool,
    /// 16, 10, 8, or 2 in the programmer mode.
    pub base: u32,
    pub width: u32,
}

impl Default for Style {
    fn default() -> Style {
        Style { precision: 16, exponential: false, base: 10, width: 64 }
    }
}

pub struct View {
    pub error: Option<CalcError>,
    /// Typed text while typing, otherwise the number itself counts.
    pub entry: Option<String>,
    pub value: Option<Value>,
    pub expression: Vec<Token>,
    pub parentheses: usize,
    pub style: Style,
}

pub trait Machine {
    /// One key: "digit:7", "plus", "equals", …
    fn press(&mut self, key: &str);
    fn view(&self) -> View;
    fn memory(&self) -> Vec<Value>;
    fn history(&self) -> &[HistoryItem];
    fn memory_add_at(&mut self, index: usize, subtract: bool);
    fn memory_recall_at(&mut self, index: usize);
    fn memory_remove(&mut self, index: usize);
    fn history_recall(&mut self, index: usize);
    /// A number written with "." (programmer: in the current base).
    fn paste(&mut self, text: &str) -> bool;
}

pub const HISTORY_LIMIT: usize = 100;
pub const MEMORY_LIMIT: usize = 100;

/// The digits of a typed entry that count toward the limit.
pub fn count_digits(entry: &str) -> usize {
    let rest = entry.strip_prefix('-').unwrap_or(entry);
    let rest = if let Some(after) = rest.strip_prefix("0.") {
        after.trim_start_matches('0')
    } else if rest == "0" {
        ""
    } else {
        rest
    };
    rest.chars().filter(|c| *c != '.').count()
}

/// "1.", "-12" and friends as a number.
pub fn parse_entry(entry: &str, exponent: Option<&str>) -> crate::rational::Calc {
    let mantissa = entry.strip_suffix('.').unwrap_or(entry);
    match exponent {
        Some(power) => Rational::parse(&format!("{mantissa}e{power}")),
        None => Rational::parse(mantissa),
    }
}

/// A pasted number that is short enough to be typed on.
pub fn is_plain_number(text: &str, limit: usize) -> bool {
    let rest = text.strip_prefix('-').unwrap_or(text);
    let (whole, fraction) = match rest.split_once('.') {
        Some((w, f)) => (w, Some(f)),
        None => (rest, None),
    };
    let digits = |s: &str| !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit());
    digits(whole) && (whole == "0" || !whole.starts_with('0')) && fraction.is_none_or(digits) && count_digits(text) <= limit
}
