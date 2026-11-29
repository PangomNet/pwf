//! The functions of the scientific mode, a port of `functions.js`. They work on
//! fixed-point numbers with 70 places and hand back values that are good for at
//! least 45 digits; the display shows 32.

use crate::bigint::Int;
use crate::rational::{Calc, CalcError, Rational, MAX_EXPONENT};
use std::cmp::Ordering;
use std::sync::OnceLock;

const PLACES: usize = 70;
const FACTORIAL_LIMIT: i64 = 3248;

fn unit() -> &'static Int {
    static UNIT: OnceLock<Int> = OnceLock::new();
    UNIT.get_or_init(|| Int::pow10(PLACES))
}
fn int(value: i64) -> Int {
    Int::from(value)
}
fn times(a: &Int, b: &Int) -> Int {
    a.mul(b).div(unit())
}
fn over(a: &Int, b: &Int) -> Int {
    a.mul(unit()).div(b)
}
fn whole(value: i64) -> Int {
    int(value).mul(unit())
}
fn fixed(value: &Rational) -> Int {
    value.n.mul(unit()).div(&value.d)
}
fn result(number: Int, exponent: i64) -> Calc {
    Rational::approximate(number, PLACES as i64 - exponent)
}
fn one() -> Rational {
    Rational::one()
}

pub fn absolute(value: &Rational) -> Calc {
    Ok(value.abs())
}
/// Toward zero, as the original's Integer().
pub fn truncate(value: &Rational) -> Rational {
    Rational::whole(value.n.div(&value.d))
}
pub fn floor(value: &Rational) -> Calc {
    if value.is_neg() && !value.is_integer() {
        truncate(value).sub(&one())
    } else {
        Ok(truncate(value))
    }
}
pub fn ceiling(value: &Rational) -> Calc {
    if !value.is_neg() && !value.is_zero() && !value.is_integer() {
        truncate(value).add(&one())
    } else {
        Ok(truncate(value))
    }
}

/// The integer square root of a fixed-point number, again fixed-point.
fn root_of(number: &Int) -> Int {
    number.mul(unit()).isqrt()
}

fn inverse_hyperbolic_tangent(t: &Int) -> Int {
    let square = times(t, t);
    let mut term = t.clone();
    let mut sum = Int::zero();
    let mut k = 1i64;
    while !term.is_zero() {
        sum = sum.add(&term.div(&int(k)));
        term = times(&term, &square);
        k += 2;
    }
    sum
}

fn small_logarithm(number: &Int) -> Int {
    let mut reduced = number.clone();
    for _ in 0..6 {
        reduced = root_of(&reduced);
    }
    int(128).mul(&inverse_hyperbolic_tangent(&over(&reduced.sub(unit()), &reduced.add(unit()))))
}

fn ln10() -> &'static Int {
    static VALUE: OnceLock<Int> = OnceLock::new();
    VALUE.get_or_init(|| small_logarithm(&whole(10)))
}

/// atan(1/x) for Machin's formula, with the given scale.
fn inverse_tangent_of_reciprocal(x: i64, scale: &Int) -> Int {
    let mut term = scale.div(&int(x));
    let square = int(x * x);
    let mut sum = Int::zero();
    let mut k = 1i64;
    let mut positive = true;
    while !term.is_zero() {
        let part = term.div(&int(k));
        sum = if positive { sum.add(&part) } else { sum.sub(&part) };
        term = term.div(&square);
        k += 2;
        positive = !positive;
    }
    sum
}

fn pi_scaled(scale: &Int) -> Int {
    int(16).mul(&inverse_tangent_of_reciprocal(5, scale)).sub(&int(4).mul(&inverse_tangent_of_reciprocal(239, scale)))
}

fn pi_fixed() -> &'static Int {
    static VALUE: OnceLock<Int> = OnceLock::new();
    VALUE.get_or_init(|| pi_scaled(unit()))
}

/// e^x = mantissa × 10^exponent
fn exponential_parts(x: &Int) -> Calc<(Int, i64)> {
    let exponent = x.div(ln10());
    if exponent.abs() > int(MAX_EXPONENT + 1) {
        return Err(CalcError::Overflow);
    }
    let rest = x.sub(&exponent.mul(ln10())).div(&int(256));
    let mut term = unit().clone();
    let mut sum = unit().clone();
    let mut k = 1i64;
    while !term.is_zero() {
        term = times(&term, &rest).div(&int(k));
        sum = sum.add(&term);
        k += 1;
    }
    for _ in 0..8 {
        sum = times(&sum, &sum);
    }
    Ok((sum, exponent.to_i64().ok_or(CalcError::Overflow)?))
}

pub fn exponential(value: &Rational) -> Calc {
    if value.n.abs().div(&value.d) > int(100_000) {
        return Err(CalcError::Overflow);
    }
    let (mantissa, exponent) = exponential_parts(&fixed(value))?;
    result(mantissa, exponent)
}

fn logarithm_fixed(value: &Rational) -> Calc<Int> {
    if value.is_neg() || value.is_zero() {
        return Err(CalcError::InvalidInput);
    }
    let exponent = value.to_digits(1).exponent;
    let shift = Int::pow10(exponent.unsigned_abs() as usize);
    let mantissa = if exponent >= 0 {
        value.n.mul(unit()).div(&value.d.mul(&shift))
    } else {
        value.n.mul(&shift).mul(unit()).div(&value.d)
    };
    Ok(small_logarithm(&mantissa).add(&int(exponent).mul(ln10())))
}

pub fn natural_logarithm(value: &Rational) -> Calc {
    result(logarithm_fixed(value)?, 0)
}

/// Halves are rounded toward positive infinity, then truncated, as in the web version.
fn nearest(value: &Rational) -> Int {
    let two = int(2);
    let shifted = if value.is_neg() { value.n.mul(&two).sub(&value.d) } else { value.n.mul(&two).add(&value.d) };
    shifted.div(&value.d.mul(&two))
}

pub fn logarithm10(value: &Rational) -> Calc {
    let found = result(over(&logarithm_fixed(value)?, ln10()), 0)?;
    let rounded = found.n.mul(&int(2)).add(&found.d).div(&found.d.mul(&int(2)));
    if !rounded.is_neg() && rounded < int(10001) && value.d.is_one() {
        let power = rounded.to_i64().unwrap_or(0) as usize;
        if value.n == Int::pow10(power) {
            return Ok(Rational::whole(rounded));
        }
    }
    Ok(found)
}

pub fn logarithm_base(value: &Rational, base: &Rational) -> Calc {
    natural_logarithm(value)?.div(&natural_logarithm(base)?)
}

fn integer_power(base: &Rational, exponent: &Int) -> Calc {
    let count = exponent.abs();
    if !base.is_zero() {
        let digits = base.to_digits(1).exponent.unsigned_abs();
        if Int::from(digits).mul(&count) > int(MAX_EXPONENT + 1) {
            return Err(CalcError::Overflow);
        }
    }
    let mut answer = one();
    let mut factor = base.clone();
    let mut rest = count;
    while !rest.is_zero() {
        if rest.is_odd() {
            answer = answer.mul(&factor)?;
        }
        if rest > Int::one() {
            factor = factor.mul(&factor)?;
        }
        rest = rest.shr(1);
    }
    if exponent.is_neg() {
        one().div(&answer)
    } else {
        Ok(answer)
    }
}

pub fn power(base: &Rational, exponent: &Rational) -> Calc {
    if exponent.is_integer() && exponent.n.abs() <= int(1_000_000) {
        return integer_power(base, &exponent.n);
    }
    if base.is_zero() {
        return if exponent.is_neg() { Err(CalcError::DivideByZero) } else { Ok(Rational::zero()) };
    }
    if base.is_neg() {
        // A negative base only has a real power for an odd denominator.
        if !exponent.d.is_odd() {
            return Err(CalcError::InvalidInput);
        }
        let positive = power(&base.neg(), exponent)?;
        return Ok(if exponent.n.is_odd() { positive.neg() } else { positive });
    }
    if exponent.n.is_one() && exponent.d == int(2) {
        return base.sqrt();
    }
    let (mantissa, shift) = exponential_parts(&times(&logarithm_fixed(base)?, &fixed(exponent)))?;
    result(mantissa, shift)
}

pub fn root(value: &Rational, degree: &Rational) -> Calc {
    if degree.is_zero() {
        return Err(CalcError::InvalidInput);
    }
    if degree.is_integer() && degree.n == int(2) {
        return value.sqrt();
    }
    let found = power(value, &one().div(degree)?)?;
    if found.exact || !degree.is_integer() || degree.n.abs() > int(64) {
        return Ok(found);
    }
    // Whole answers, such as the cube root of 27, stay exact.
    let two = int(2);
    let rounded = Rational::whole(found.n.mul(&two).add(&found.d).div(&found.d.mul(&two)));
    let near = if value.is_neg() { rounded.abs().neg() } else { rounded };
    let check = integer_power(&near, &degree.n)?;
    Ok(if check.n.mul(&value.d) == value.n.mul(&check.d) { near } else { found })
}

pub fn pi() -> Calc {
    result(pi_fixed().clone(), 0)
}
pub fn euler() -> Calc {
    exponential(&one())
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Angle {
    Deg,
    Rad,
    Grad,
}

impl Angle {
    pub fn code(self) -> &'static str {
        match self {
            Angle::Deg => "deg",
            Angle::Rad => "rad",
            Angle::Grad => "grad",
        }
    }
    pub fn next(self) -> Angle {
        match self {
            Angle::Deg => Angle::Rad,
            Angle::Rad => Angle::Grad,
            Angle::Grad => Angle::Deg,
        }
    }
    fn half_turn(self) -> i64 {
        if self == Angle::Grad {
            200
        } else {
            180
        }
    }
}

fn waves(angle: &Int) -> (Int, Int) {
    let mut sine = Int::zero();
    let mut cosine = Int::zero();
    let mut term = unit().clone();
    let mut k = 0i64;
    while !term.is_zero() {
        match k % 4 {
            0 => cosine = cosine.add(&term),
            1 => sine = sine.add(&term),
            2 => cosine = cosine.sub(&term),
            _ => sine = sine.sub(&term),
        }
        term = times(&term, angle).div(&int(k + 1));
        if k > 400 {
            break;
        }
        k += 1;
    }
    (sine, cosine)
}

/// Sine and cosine, with exact values at quarter turns.
fn circle(value: &Rational, angle_unit: Angle) -> Calc<(Rational, Rational)> {
    if value.n.abs().div(&value.d) >= Int::pow10(15) {
        return Err(CalcError::InvalidInput);
    }
    let mut angle = if angle_unit == Angle::Rad {
        fixed(value).rem(&int(2).mul(pi_fixed()))
    } else {
        let half = angle_unit.half_turn();
        // Whole turns come off exactly, so sin(180°) is 0 and not almost 0.
        let turn = int(2 * half).mul(&value.d);
        let rest_top = value.n.rem(&turn).add(&turn).rem(&turn);
        let rest = Rational::make(rest_top, value.d.clone(), true)?;
        let quarters = rest.div(&Rational::integer(half / 2))?;
        if quarters.is_integer() {
            let q = quarters.n.to_i64().unwrap_or(0) as usize % 4;
            return Ok((Rational::integer([0, 1, 0, -1][q]), Rational::integer([1, 0, -1, 0][q])));
        }
        fixed(&rest).mul(pi_fixed()).div(&int(half).mul(unit()))
    };
    let full = int(2).mul(pi_fixed());
    if angle > *pi_fixed() {
        angle = angle.sub(&full);
    }
    if angle < pi_fixed().neg() {
        angle = angle.add(&full);
    }
    let (sine, cosine) = waves(&angle);
    Ok((result(sine, 0)?, result(cosine, 0)?))
}

fn is_noise(value: &Rational) -> bool {
    value.is_zero() || value.to_digits(1).exponent < -48
}
fn quotient(a: &Rational, b: &Rational) -> Calc {
    if is_noise(b) {
        return Err(CalcError::InvalidInput);
    }
    a.div(b)
}

pub fn sine(value: &Rational, u: Angle) -> Calc {
    Ok(circle(value, u)?.0)
}
pub fn cosine(value: &Rational, u: Angle) -> Calc {
    Ok(circle(value, u)?.1)
}
pub fn tangent(value: &Rational, u: Angle) -> Calc {
    let (s, c) = circle(value, u)?;
    quotient(&s, &c)
}
pub fn secant(value: &Rational, u: Angle) -> Calc {
    quotient(&one(), &circle(value, u)?.1)
}
pub fn cosecant(value: &Rational, u: Angle) -> Calc {
    quotient(&one(), &circle(value, u)?.0)
}
pub fn cotangent(value: &Rational, u: Angle) -> Calc {
    let (s, c) = circle(value, u)?;
    quotient(&c, &s)
}

fn arc_tangent_fixed(x: &Int) -> Int {
    if x.is_neg() {
        return arc_tangent_fixed(&x.neg()).neg();
    }
    if x > unit() {
        return pi_fixed().div(&int(2)).sub(&arc_tangent_fixed(&over(unit(), x)));
    }
    let mut reduced = x.clone();
    for _ in 0..4 {
        let under = unit().add(&root_of(&unit().add(&times(&reduced, &reduced))));
        reduced = over(&reduced, &under);
    }
    let square = times(&reduced, &reduced);
    let mut term = reduced;
    let mut sum = Int::zero();
    let mut k = 1i64;
    let mut positive = true;
    while !term.is_zero() {
        let part = term.div(&int(k));
        sum = if positive { sum.add(&part) } else { sum.sub(&part) };
        term = times(&term, &square);
        k += 2;
        positive = !positive;
    }
    int(16).mul(&sum)
}

fn from_radians(angle: &Int, u: Angle) -> Calc {
    if u == Angle::Rad {
        return result(angle.clone(), 0);
    }
    let found = result(angle.mul(&int(u.half_turn())).mul(unit()).div(pi_fixed()), 0)?;
    // asin(0.5) is 30°: snap what is within the noise of a whole number.
    let rounded = Rational::whole(nearest(&found));
    let gap = found.sub(&rounded)?;
    Ok(if gap.is_zero() || gap.to_digits(1).exponent < -48 { rounded } else { found })
}

pub fn arc_tangent(value: &Rational, u: Angle) -> Calc {
    from_radians(&arc_tangent_fixed(&fixed(value)), u)
}

pub fn arc_sine(value: &Rational, u: Angle) -> Calc {
    if value.n.abs() > value.d {
        return Err(CalcError::InvalidInput);
    }
    let x = fixed(value);
    let rest = unit().sub(&times(&x, &x));
    if rest.is_zero() {
        let quarter = pi_fixed().div(&int(2));
        return from_radians(&if !x.is_neg() { quarter } else { pi_fixed().neg().div(&int(2)) }, u);
    }
    from_radians(&arc_tangent_fixed(&over(&x, &root_of(&rest))), u)
}

pub fn arc_cosine(value: &Rational, u: Angle) -> Calc {
    if value.n.abs() > value.d {
        return Err(CalcError::InvalidInput);
    }
    let x = fixed(value);
    let rest = unit().sub(&times(&x, &x));
    if x.is_zero() {
        return from_radians(&pi_fixed().div(&int(2)), u);
    }
    let angle = arc_tangent_fixed(&over(&root_of(&rest), &x));
    from_radians(&if x.is_neg() { angle.add(pi_fixed()) } else { angle }, u)
}

fn half() -> Rational {
    Rational::small(1, 2)
}
fn exponential_pair(value: &Rational) -> Calc<(Rational, Rational)> {
    let up = exponential(value)?;
    let down = one().div(&up)?;
    Ok((up, down))
}
pub fn hyperbolic_sine(value: &Rational) -> Calc {
    if value.is_zero() {
        return Ok(Rational::zero());
    }
    let (up, down) = exponential_pair(value)?;
    up.sub(&down)?.mul(&half())
}
pub fn hyperbolic_cosine(value: &Rational) -> Calc {
    if value.is_zero() {
        return Ok(one());
    }
    let (up, down) = exponential_pair(value)?;
    up.add(&down)?.mul(&half())
}
pub fn hyperbolic_tangent(value: &Rational) -> Calc {
    let s = hyperbolic_sine(value)?;
    s.div(&hyperbolic_cosine(value)?)
}
pub fn hyperbolic_secant(value: &Rational) -> Calc {
    one().div(&hyperbolic_cosine(value)?)
}
pub fn hyperbolic_cosecant(value: &Rational) -> Calc {
    if value.is_zero() {
        return Err(CalcError::InvalidInput);
    }
    one().div(&hyperbolic_sine(value)?)
}
pub fn hyperbolic_cotangent(value: &Rational) -> Calc {
    if value.is_zero() {
        return Err(CalcError::InvalidInput);
    }
    let c = hyperbolic_cosine(value)?;
    c.div(&hyperbolic_sine(value)?)
}

fn root_plus_square(value: &Rational, shift: &Rational) -> Calc {
    value.mul(value)?.add(shift)?.sqrt()
}
pub fn arc_hyperbolic_sine(value: &Rational) -> Calc {
    if value.is_zero() {
        return Ok(Rational::zero());
    }
    let positive = natural_logarithm(&value.abs().add(&root_plus_square(value, &one())?)?)?;
    Ok(if value.is_neg() { positive.neg() } else { positive })
}
pub fn arc_hyperbolic_cosine(value: &Rational) -> Calc {
    match value.n.cmp(&value.d) {
        Ordering::Less => Err(CalcError::InvalidInput),
        Ordering::Equal => Ok(Rational::zero()),
        Ordering::Greater => natural_logarithm(&value.add(&root_plus_square(value, &one().neg())?)?),
    }
}
pub fn arc_hyperbolic_tangent(value: &Rational) -> Calc {
    if value.n.abs() >= value.d {
        return Err(CalcError::InvalidInput);
    }
    let ratio = one().add(value)?.div(&one().sub(value)?)?;
    natural_logarithm(&ratio)?.mul(&half())
}

const SPOUGE: i64 = 62;
const WIDE: usize = 150;

struct Spouge {
    first: Int,
    terms: Vec<Int>,
}

fn spouge() -> &'static Spouge {
    static VALUE: OnceLock<Spouge> = OnceLock::new();
    VALUE.get_or_init(|| {
        let scale = Int::pow10(WIDE);
        let mul = |x: &Int, y: &Int| x.mul(y).div(&scale);
        let wide_root = |x: &Int| x.mul(&scale).isqrt();
        let e = {
            let mut term = scale.clone();
            let mut sum = scale.clone();
            let mut k = 1i64;
            while !term.is_zero() {
                term = term.div(&int(k));
                sum = sum.add(&term);
                k += 1;
            }
            sum
        };
        let mut powers = vec![scale.clone()];
        for k in 1..SPOUGE as usize {
            powers.push(mul(&powers[k - 1], &e));
        }
        let mut terms = Vec::new();
        let mut factorial_before = Int::one();
        for k in 1..SPOUGE {
            if k > 1 {
                factorial_before = factorial_before.mul(&int(k - 1));
            }
            let base = int(SPOUGE - k);
            // (a − k)^(k − ½) = (a − k)^k / √(a − k)
            let powered = base.pow(k as u32).mul(&scale).mul(&scale).div(&wide_root(&base.mul(&scale)));
            let term = mul(&powered, &powers[(SPOUGE - k) as usize]).div(&factorial_before);
            terms.push(if k % 2 == 1 { term } else { term.neg() });
        }
        let first = wide_root(&int(2).mul(pi_fixed()).mul(&scale.div(unit())));
        Spouge { first, terms }
    })
}

/// Γ(x + 1) for 0 < x ≤ 1, with Spouge's approximation.
fn gamma_next(value: &Rational) -> Calc {
    let table = spouge();
    let scale = Int::pow10(WIDE);
    let z = value.n.mul(&scale).div(&value.d);
    let mut sum = table.first.clone();
    for (index, term) in table.terms.iter().enumerate() {
        sum = sum.add(&term.mul(&scale).div(&z.add(&int(index as i64 + 1).mul(&scale))));
    }
    let shifted = value.add(&Rational::integer(SPOUGE))?;
    let half_more = value.add(&half())?;
    let exponent = half_more.mul(&natural_logarithm(&shifted)?)?.sub(&shifted)?;
    exponential(&exponent)?.mul(&Rational::approximate(sum, WIDE as i64)?)
}

pub fn factorial(value: &Rational) -> Calc {
    if value.is_integer() {
        if value.is_neg() {
            return Err(CalcError::InvalidInput);
        }
        if value.n > int(FACTORIAL_LIMIT) {
            return Err(CalcError::Overflow);
        }
        let mut product = Int::one();
        for k in 2..=value.n.to_i64().unwrap_or(0) {
            product = product.mul(&int(k));
        }
        return Rational::make(product, Int::one(), true);
    }
    if value.n.abs().div(&value.d) > int(FACTORIAL_LIMIT) {
        return Err(if value.is_neg() { CalcError::InvalidInput } else { CalcError::Overflow });
    }
    let mut x = value.clone();
    let mut outside = one();
    while x.is_neg() {
        x = x.add(&one())?;
        outside = outside.div(&x)?;
    }
    while x.n > x.d {
        outside = outside.mul(&x)?;
        x = x.sub(&one())?;
    }
    outside.mul(&gamma_next(&x)?)
}

/// Degrees as a decimal number to degrees.minutesseconds, and back.
pub fn sexagesimal(value: &Rational, back: bool) -> Calc {
    let (from, to) = if back { (100, 60) } else { (60, 100) };
    let degrees = truncate(value);
    let minutes_all = value.sub(&degrees)?.mul(&Rational::integer(from))?;
    let minutes = truncate(&minutes_all);
    let seconds = minutes_all.sub(&minutes)?.mul(&Rational::integer(from))?;
    let scaled = seconds.div(&Rational::integer(to))?;
    degrees.add(&minutes.add(&scaled)?.div(&Rational::integer(to))?)
}

/// The remainder with the sign of the divisor, as in the scientific mode.
pub fn modulo(a: &Rational, b: &Rational) -> Calc {
    if b.is_zero() {
        return Err(CalcError::Undefined);
    }
    a.sub(&b.mul(&floor(&a.div(b)?)?)?)
}
