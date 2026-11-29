//! Writing numbers and expressions the way a language writes them; a port of
//! `format.js`.

use crate::machine::{Style, Token, Value};
use crate::programmer::digits_of;
use crate::rational::Rational;

#[derive(Clone, Copy, Debug)]
pub struct Separators {
    pub decimal: char,
    /// None leaves the groups out.
    pub group: Option<char>,
}

pub const GERMAN: Separators = Separators { decimal: ',', group: Some('.') };
pub const ENGLISH: Separators = Separators { decimal: '.', group: Some(',') };

fn grouped(digits: &str, size: usize, mark: Option<char>) -> String {
    let Some(mark) = mark else { return digits.to_string() };
    let count = digits.chars().count();
    let mut out = String::with_capacity(count + count / size);
    for (index, c) in digits.chars().enumerate() {
        if index > 0 && (count - index) % size == 0 {
            out.push(mark);
        }
        out.push(c);
    }
    out
}

/// Typed text keeps its trailing separator and zeros: "1200.50" → "1.200,50".
pub fn format_entry(entry: &str, s: Separators) -> String {
    let (sign, rest) = match entry.strip_prefix('-') {
        Some(rest) => ("-", rest),
        None => ("", entry),
    };
    if let Some((number, power)) = rest.split_once('e') {
        return format!("{}e{power}", format_entry(&format!("{sign}{number}"), s));
    }
    match rest.split_once('.') {
        Some((whole, fraction)) => format!("{sign}{}{}{fraction}", grouped(whole, 3, s.group), s.decimal),
        None => format!("{sign}{}", grouped(rest, 3, s.group)),
    }
}

pub fn format_number(value: &Rational, s: Separators, style: Style) -> String {
    let precision = style.precision;
    let d = value.to_digits(precision);
    let sign = if d.negative { "-" } else { "" };
    let leading_zeros = if d.exponent < 0 { (-d.exponent - 1) as usize } else { 0 };
    if style.exponential || d.exponent >= precision as i64 || leading_zeros + d.digits.len() > precision + 1 {
        let rest = &d.digits[1..];
        let mark = if !rest.is_empty() || style.exponential { s.decimal.to_string() } else { String::new() };
        return format!(
            "{sign}{}{mark}{rest}e{}{}",
            &d.digits[..1],
            if d.exponent < 0 { '-' } else { '+' },
            d.exponent.unsigned_abs()
        );
    }
    if d.exponent < 0 {
        return format!("{sign}0{}{}{}", s.decimal, "0".repeat(leading_zeros), d.digits);
    }
    let length = d.exponent as usize + 1;
    let mut whole = d.digits.chars().take(length).collect::<String>();
    while whole.len() < length {
        whole.push('0');
    }
    let fraction = if d.digits.len() > length { format!("{}{}", s.decimal, &d.digits[length..]) } else { String::new() };
    format!("{sign}{}{fraction}", grouped(&whole, 3, s.group))
}

/// DEC in groups of three with the language's separator, HEX and BIN in fours
/// and OCT in threes with spaces.
pub fn format_integer(bits: u64, base: u32, width: u32, s: Separators) -> String {
    let text = digits_of(bits, base, width);
    if base == 10 {
        return match text.strip_prefix('-') {
            Some(rest) => format!("-{}", grouped(rest, 3, s.group)),
            None => grouped(&text, 3, s.group),
        };
    }
    grouped(&text, if base == 8 { 3 } else { 4 }, s.group.map(|_| ' '))
}

pub fn format_value(value: &Value, s: Separators, style: Style) -> String {
    match value {
        Value::Number(number) => format_number(number, s, style),
        Value::Bits(bits) => format_integer(*bits, style.base, style.width, s),
    }
}

fn operator_sign(symbol: &str) -> &str {
    match symbol {
        "-" => "−",
        "*" => "×",
        "/" => "÷",
        "mod" => "Mod",
        "pow" => "^",
        "root" => "yroot",
        "logbase" => "log base",
        "and" => "AND",
        "or" => "OR",
        "xor" => "XOR",
        "nand" => "NAND",
        "nor" => "NOR",
        "lsh" => "Lsh",
        "rsh" | "rshl" => "Rsh",
        other => other,
    }
}

fn function_name(name: &str) -> &str {
    match name {
        "reciprocal" => "1/",
        "square" => "sqr",
        "sqrt" => "√",
        "factorial" => "fact",
        "pow10" => "10^",
        "pow2" => "2^",
        "powe" => "e^",
        "asin" => "sin⁻¹",
        "acos" => "cos⁻¹",
        "atan" => "tan⁻¹",
        "asec" => "sec⁻¹",
        "acsc" => "csc⁻¹",
        "acot" => "cot⁻¹",
        "asinh" => "sinh⁻¹",
        "acosh" => "cosh⁻¹",
        "atanh" => "tanh⁻¹",
        "asech" => "sech⁻¹",
        "acsch" => "csch⁻¹",
        "acoth" => "coth⁻¹",
        "rol" => "RoL",
        "ror" => "RoR",
        "rolc" => "RoLC",
        "rorc" => "RoRC",
        other => other,
    }
}

fn format_token(token: &Token, s: Separators, style: Style) -> String {
    match token {
        Token::Equals => "=".into(),
        Token::Paren => "(".into(),
        Token::Op(symbol) => operator_sign(symbol).into(),
        Token::Group(tokens) => format!("({})", format_expression(tokens, s, style)),
        Token::Fn { name, arg, unit } => {
            let argument = match arg.as_ref() {
                Token::Group(tokens) => format_expression(tokens, s, style),
                other => format_token(other, s, style),
            };
            let mark = match unit.map(|u| u.code()) {
                Some("deg") => "₀",
                Some("rad") => "ᵣ",
                Some("grad") => "₉",
                _ => "",
            };
            format!("{}{mark}({argument})", function_name(name))
        }
        Token::Num(value) => format_value(value, s, style),
    }
}

pub fn format_expression(tokens: &[Token], s: Separators, style: Style) -> String {
    tokens.iter().map(|t| format_token(t, s, style)).collect::<Vec<_>>().join(" ")
}

/// Checks "digits with groups of three, one decimal part, one exponent".
fn matches(text: &str, decimal: char, group: char) -> bool {
    let body = text.strip_prefix(['+', '-']).unwrap_or(text);
    let (mantissa, exponent) = match body.find(['e', 'E']) {
        Some(at) => (&body[..at], Some(&body[at + 1..])),
        None => (body, None),
    };
    let digits = |t: &str| !t.is_empty() && t.bytes().all(|b| b.is_ascii_digit());
    if let Some(power) = exponent {
        let power = power.strip_prefix(['+', '-']).unwrap_or(power);
        if !digits(power) || power.len() > 5 {
            return false;
        }
    }
    let (whole, fraction) = match mantissa.split_once(decimal) {
        Some((w, f)) => (w, Some(f)),
        None => (mantissa, None),
    };
    if fraction.is_some_and(|f| !digits(f)) {
        return false;
    }
    let parts: Vec<&str> = whole.split(group).collect();
    if parts.len() == 1 {
        return digits(parts[0]);
    }
    digits(parts[0]) && parts[0].len() <= 3 && parts[1..].iter().all(|p| p.len() == 3 && digits(p))
}

/// Reads a number from the clipboard; the language of the window is tried
/// first. Returns the number with "." as decimal separator.
pub fn read_number(text: &str, s: Separators) -> Option<String> {
    let mut cleaned: String = text
        .trim()
        .chars()
        .filter(|c| !c.is_whitespace() && !matches!(c, '\u{a0}' | '\u{202f}' | '\''))
        .collect();
    if let Some(rest) = cleaned.strip_prefix('−') {
        cleaned = format!("-{rest}");
    }
    if cleaned.chars().count() > 200 {
        return None;
    }
    let other = if s.decimal == ',' { ENGLISH } else { GERMAN };
    for convention in [s, other] {
        let group = if convention.decimal == ',' { '.' } else { ',' };
        if matches(&cleaned, convention.decimal, group) {
            let plain = cleaned.replace(group, "").replace(convention.decimal, ".");
            return Some(plain.strip_prefix('+').map(str::to_string).unwrap_or(plain));
        }
    }
    None
}
