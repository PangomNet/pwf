//! Exact fractions, so that 0.1 + 0.2 is 0.3 and 1 / 3 * 3 is 1. A port of
//! `rational.js` of the web version.

use crate::bigint::Int;
use std::cmp::Ordering;

/// Significant digits kept when a value has to be approximated.
const PRECISION: usize = 50;
/// Fractions with longer parts are approximated, so calculating stays fast.
const MAX_DIGITS: usize = 1000;
/// Results of this size or beyond (or this close to zero) are an overflow.
pub const MAX_EXPONENT: i64 = 10000;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CalcError {
    DivideByZero,
    Undefined,
    InvalidInput,
    Overflow,
}

impl CalcError {
    /// The name the web version uses; also the key of the message.
    pub fn code(self) -> &'static str {
        match self {
            CalcError::DivideByZero => "divideByZero",
            CalcError::Undefined => "undefined",
            CalcError::InvalidInput => "invalidInput",
            CalcError::Overflow => "overflow",
        }
    }
}

pub type Calc<T = Rational> = Result<T, CalcError>;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Rational {
    pub n: Int,
    /// Always positive.
    pub d: Int,
    pub exact: bool,
}

/// The decimal exponent of |n / d|: 0 for 1 to 9, -1 for 0.1 to 0.9. n is not 0.
fn exponent_of(n: &Int, d: &Int) -> i64 {
    let guess = n.decimal_length() as i64 - d.decimal_length() as i64;
    let reaches = if guess >= 0 {
        n.abs() >= d.mul(&Int::pow10(guess as usize))
    } else {
        n.abs().mul(&Int::pow10((-guess) as usize)) >= *d
    };
    if reaches {
        guess
    } else {
        guess - 1
    }
}

/// Rounded to significant digits, halves away from zero.
pub struct Digits {
    pub negative: bool,
    /// Without trailing zeros; the value is d[0].d[1…] × 10^exponent.
    pub digits: String,
    pub exponent: i64,
}

fn rounded(n: &Int, d: &Int, precision: usize) -> Digits {
    if n.is_zero() {
        return Digits { negative: false, digits: "0".into(), exponent: 0 };
    }
    let mut exponent = exponent_of(n, d);
    let shift = precision as i64 - 1 - exponent;
    let numerator = if shift >= 0 { n.abs().mul(&Int::pow10(shift as usize)) } else { n.abs() };
    let denominator = if shift >= 0 { d.clone() } else { d.mul(&Int::pow10((-shift) as usize)) };
    let two = Int::from(2u64);
    let mut scaled = numerator.mul(&two).add(&denominator).div(&denominator.mul(&two));
    if scaled >= Int::pow10(precision) {
        scaled = scaled.div(&Int::from(10u64));
        exponent += 1;
    }
    let digits = scaled.digits().trim_end_matches('0').to_string();
    Digits { negative: n.is_neg(), digits, exponent }
}

impl Rational {
    pub fn to_digits(&self, precision: usize) -> Digits {
        rounded(&self.n, &self.d, precision)
    }

    fn raw(n: Int, d: Int, exact: bool) -> Rational {
        Rational { n, d, exact }
    }

    pub fn make(n: Int, d: Int, exact: bool) -> Calc {
        if d.is_zero() {
            return Err(if n.is_zero() { CalcError::Undefined } else { CalcError::DivideByZero });
        }
        if n.is_zero() {
            return Ok(Rational::raw(Int::zero(), Int::one(), exact));
        }
        let mut divisor = n.gcd(&d);
        if d.is_neg() {
            divisor = divisor.neg();
        }
        let (top, bottom) = if divisor.is_one() { (n, d) } else { (n.div(&divisor), d.div(&divisor)) };
        let (top_length, bottom_length) = (top.decimal_length(), bottom.decimal_length());
        // The exact exponent is only needed near the limits.
        let estimate = top_length as i64 - bottom_length as i64;
        if estimate.abs() >= MAX_EXPONENT - 1 {
            let exponent = exponent_of(&top, &bottom);
            if !(-MAX_EXPONENT..MAX_EXPONENT).contains(&exponent) {
                return Err(CalcError::Overflow);
            }
        }
        if top_length <= MAX_DIGITS && bottom_length <= MAX_DIGITS {
            return Ok(Rational::raw(top, bottom, exact));
        }
        let cut = rounded(&top, &bottom, PRECISION);
        let mut mantissa = Int::from_digits(&cut.digits).expect("digits");
        if cut.negative {
            mantissa = mantissa.neg();
        }
        let scale = cut.exponent - (cut.digits.len() as i64 - 1);
        Ok(if scale >= 0 {
            Rational::raw(mantissa.mul(&Int::pow10(scale as usize)), Int::one(), false)
        } else {
            Rational::raw(mantissa, Int::pow10((-scale) as usize), false)
        })
    }

    pub fn zero() -> Rational {
        Rational::raw(Int::zero(), Int::one(), true)
    }
    pub fn one() -> Rational {
        Rational::integer(1)
    }
    pub fn integer(value: i64) -> Rational {
        Rational::raw(Int::from(value), Int::one(), true)
    }
    pub fn whole(value: Int) -> Rational {
        Rational::raw(value, Int::one(), true)
    }
    /// A reduced fraction from two small integers; the second is not zero.
    pub fn small(n: i64, d: i64) -> Rational {
        Rational::make(Int::from(n), Int::from(d), true).expect("small fraction")
    }
    /// A computed value, given as a fixed-point integer with so many places.
    pub fn approximate(number: Int, places: i64) -> Calc {
        if places >= 0 {
            Rational::make(number, Int::pow10(places as usize), false)
        } else {
            Rational::make(number.mul(&Int::pow10((-places) as usize)), Int::one(), false)
        }
    }

    /// Reads a number written with "." such as "-12.5e+3".
    pub fn parse(text: &str) -> Calc {
        let text = text.trim();
        let (sign, rest) = match text.as_bytes().first() {
            Some(b'-') => (true, &text[1..]),
            Some(b'+') => (false, &text[1..]),
            _ => (false, text),
        };
        let (mantissa_text, power_text) = match rest.find(['e', 'E']) {
            Some(at) => (&rest[..at], Some(&rest[at + 1..])),
            None => (rest, None),
        };
        let (whole, fraction) = match mantissa_text.find('.') {
            Some(at) => (&mantissa_text[..at], &mantissa_text[at + 1..]),
            None => (mantissa_text, ""),
        };
        let digits_only = |s: &str| s.bytes().all(|b| b.is_ascii_digit());
        if whole.is_empty() || !digits_only(whole) || !digits_only(fraction) {
            return Err(CalcError::InvalidInput);
        }
        let power: i64 = match power_text {
            None => 0,
            Some(p) => {
                let body = p.strip_prefix(['+', '-']).unwrap_or(p);
                if body.is_empty() || body.len() > 6 || !digits_only(body) {
                    return Err(CalcError::InvalidInput);
                }
                p.parse().map_err(|_| CalcError::InvalidInput)?
            }
        };
        let scale = power - fraction.len() as i64;
        if scale.abs() > 2 * MAX_EXPONENT {
            return Err(CalcError::Overflow);
        }
        let mut mantissa = Int::from_digits(&format!("{whole}{fraction}")).ok_or(CalcError::InvalidInput)?;
        if sign {
            mantissa = mantissa.neg();
        }
        if scale >= 0 {
            Rational::make(mantissa.mul(&Int::pow10(scale as usize)), Int::one(), true)
        } else {
            Rational::make(mantissa, Int::pow10((-scale) as usize), true)
        }
    }

    pub fn is_zero(&self) -> bool {
        self.n.is_zero()
    }
    pub fn is_neg(&self) -> bool {
        self.n.is_neg()
    }
    pub fn is_integer(&self) -> bool {
        self.d.is_one()
    }
    pub fn neg(&self) -> Rational {
        Rational::raw(self.n.neg(), self.d.clone(), self.exact)
    }
    pub fn abs(&self) -> Rational {
        Rational::raw(self.n.abs(), self.d.clone(), self.exact)
    }
    pub fn compare(&self, other: &Rational) -> Ordering {
        self.n.mul(&other.d).cmp(&other.n.mul(&self.d))
    }

    pub fn add(&self, b: &Rational) -> Calc {
        let exact = self.exact && b.exact;
        let left = self.n.mul(&b.d);
        let right = b.n.mul(&self.d);
        let result = Rational::make(left.add(&right), self.d.mul(&b.d), exact)?;
        if !exact && !result.is_zero() {
            let larger = if left.abs() > right.abs() { left.abs() } else { right.abs() };
            // |result| < larger operand × 1e-40: only the approximation is left.
            if result.n.abs().mul(&self.d).mul(&b.d).mul(&Int::pow10(40)) < larger.mul(&result.d) {
                return Ok(Rational::raw(Int::zero(), Int::one(), false));
            }
        }
        Ok(result)
    }
    pub fn sub(&self, b: &Rational) -> Calc {
        self.add(&b.neg())
    }
    pub fn mul(&self, b: &Rational) -> Calc {
        Rational::make(self.n.mul(&b.n), self.d.mul(&b.d), self.exact && b.exact)
    }
    pub fn div(&self, b: &Rational) -> Calc {
        if b.is_zero() {
            return Err(if self.is_zero() { CalcError::Undefined } else { CalcError::DivideByZero });
        }
        Rational::make(self.n.mul(&b.d), self.d.mul(&b.n), self.exact && b.exact)
    }
    pub fn sqrt(&self) -> Calc {
        if self.is_neg() {
            return Err(CalcError::InvalidInput);
        }
        let top = self.n.isqrt();
        let bottom = self.d.isqrt();
        if top.mul(&top) == self.n && bottom.mul(&bottom) == self.d {
            return Rational::make(top, bottom, self.exact);
        }
        // sqrt(n / d) = sqrt(n × d) / d, scaled to keep PRECISION digits.
        let product = self.n.mul(&self.d);
        let shift = PRECISION.saturating_sub(product.decimal_length() / 2);
        Rational::make(product.mul(&Int::pow10(2 * shift)).isqrt(), self.d.mul(&Int::pow10(shift)), false)
    }
}
