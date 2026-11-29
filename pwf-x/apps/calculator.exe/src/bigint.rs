//! Signed whole numbers of any size, as much of them as the calculator needs.
//! Division truncates toward zero, like `BigInt` in the web version.

use std::cmp::Ordering;

const BASE: u64 = 1 << 32;

#[derive(Clone, Debug, PartialEq, Eq, Default)]
pub struct Int {
    neg: bool,
    /// Little-endian limbs without leading zeros; zero is empty.
    mag: Vec<u32>,
}

fn trim(mag: &mut Vec<u32>) {
    while mag.last() == Some(&0) {
        mag.pop();
    }
}

fn cmp_mag(a: &[u32], b: &[u32]) -> Ordering {
    a.len().cmp(&b.len()).then_with(|| a.iter().rev().cmp(b.iter().rev()))
}

fn add_mag(a: &[u32], b: &[u32]) -> Vec<u32> {
    let (long, short) = if a.len() >= b.len() { (a, b) } else { (b, a) };
    let mut out = Vec::with_capacity(long.len() + 1);
    let mut carry = 0u64;
    for (i, &limb) in long.iter().enumerate() {
        let sum = limb as u64 + short.get(i).copied().unwrap_or(0) as u64 + carry;
        out.push(sum as u32);
        carry = sum >> 32;
    }
    if carry > 0 {
        out.push(carry as u32);
    }
    out
}

/// a − b for a ≥ b.
fn sub_mag(a: &[u32], b: &[u32]) -> Vec<u32> {
    let mut out = Vec::with_capacity(a.len());
    let mut borrow = 0i64;
    for (i, &limb) in a.iter().enumerate() {
        let mut diff = limb as i64 - b.get(i).copied().unwrap_or(0) as i64 - borrow;
        borrow = 0;
        if diff < 0 {
            diff += BASE as i64;
            borrow = 1;
        }
        out.push(diff as u32);
    }
    trim(&mut out);
    out
}

fn mul_mag(a: &[u32], b: &[u32]) -> Vec<u32> {
    if a.is_empty() || b.is_empty() {
        return Vec::new();
    }
    let mut out = vec![0u32; a.len() + b.len()];
    for (i, &x) in a.iter().enumerate() {
        let mut carry = 0u64;
        for (j, &y) in b.iter().enumerate() {
            let t = out[i + j] as u64 + x as u64 * y as u64 + carry;
            out[i + j] = t as u32;
            carry = t >> 32;
        }
        let mut k = i + b.len();
        while carry > 0 {
            let t = out[k] as u64 + carry;
            out[k] = t as u32;
            carry = t >> 32;
            k += 1;
        }
    }
    trim(&mut out);
    out
}

fn divrem_small(a: &[u32], d: u32) -> (Vec<u32>, u32) {
    let mut q = vec![0u32; a.len()];
    let mut r = 0u64;
    for i in (0..a.len()).rev() {
        let t = (r << 32) | a[i] as u64;
        q[i] = (t / d as u64) as u32;
        r = t % d as u64;
    }
    trim(&mut q);
    (q, r as u32)
}

fn shl_small(a: &[u32], s: u32) -> Vec<u32> {
    let mut out = Vec::with_capacity(a.len() + 1);
    let mut carry = 0u32;
    for &x in a {
        out.push((x << s) | carry);
        carry = if s == 0 { 0 } else { x >> (32 - s) };
    }
    out.push(carry);
    out
}

/// Long division of magnitudes (Knuth, algorithm D).
fn divrem_mag(a: &[u32], b: &[u32]) -> (Vec<u32>, Vec<u32>) {
    if cmp_mag(a, b) == Ordering::Less {
        return (Vec::new(), a.to_vec());
    }
    if b.len() == 1 {
        let (q, r) = divrem_small(a, b[0]);
        return (q, if r == 0 { Vec::new() } else { vec![r] });
    }
    let s = b.last().unwrap().leading_zeros();
    let mut v = shl_small(b, s);
    trim(&mut v);
    let mut u = shl_small(a, s);
    let n = v.len();
    let m = u.len() - n;
    let mut q = vec![0u32; m];
    let top = v[n - 1] as u64;
    let next = v[n - 2] as u64;
    for j in (0..m).rev() {
        let numerator = ((u[j + n] as u64) << 32) | u[j + n - 1] as u64;
        let mut guess = numerator / top;
        let mut rest = numerator % top;
        while guess >= BASE || guess * next > ((rest << 32) | u[j + n - 2] as u64) {
            guess -= 1;
            rest += top;
            if rest >= BASE {
                break;
            }
        }
        let mut borrow = 0i64;
        let mut carry = 0u64;
        for i in 0..n {
            let product = guess * v[i] as u64 + carry;
            carry = product >> 32;
            let t = u[i + j] as i64 - (product & 0xffff_ffff) as i64 - borrow;
            u[i + j] = t as u32;
            borrow = i64::from(t < 0);
        }
        let t = u[j + n] as i64 - carry as i64 - borrow;
        u[j + n] = t as u32;
        if t < 0 {
            // The guess was one too large: add the divisor back.
            guess -= 1;
            let mut carry = 0u64;
            for i in 0..n {
                let sum = u[i + j] as u64 + v[i] as u64 + carry;
                u[i + j] = sum as u32;
                carry = sum >> 32;
            }
            u[j + n] = u[j + n].wrapping_add(carry as u32);
        }
        q[j] = guess as u32;
    }
    trim(&mut q);
    u.truncate(n);
    let mut r = Vec::with_capacity(n);
    for i in 0..n {
        let high = if s == 0 || i + 1 >= n { 0 } else { u[i + 1] << (32 - s) };
        r.push((u[i] >> s) | high);
    }
    trim(&mut r);
    (q, r)
}

impl Int {
    fn make(neg: bool, mut mag: Vec<u32>) -> Int {
        trim(&mut mag);
        let neg = neg && !mag.is_empty();
        Int { neg, mag }
    }

    pub fn zero() -> Int {
        Int::default()
    }
    pub fn one() -> Int {
        Int::from(1u64)
    }
    pub fn is_zero(&self) -> bool {
        self.mag.is_empty()
    }
    pub fn is_neg(&self) -> bool {
        self.neg
    }
    pub fn is_odd(&self) -> bool {
        self.mag.first().is_some_and(|x| x & 1 == 1)
    }
    pub fn is_one(&self) -> bool {
        !self.neg && self.mag.len() == 1 && self.mag[0] == 1
    }
    pub fn abs(&self) -> Int {
        Int::make(false, self.mag.clone())
    }
    pub fn neg(&self) -> Int {
        Int::make(!self.neg, self.mag.clone())
    }
    pub fn add(&self, o: &Int) -> Int {
        if self.neg == o.neg {
            return Int::make(self.neg, add_mag(&self.mag, &o.mag));
        }
        match cmp_mag(&self.mag, &o.mag) {
            Ordering::Less => Int::make(o.neg, sub_mag(&o.mag, &self.mag)),
            _ => Int::make(self.neg, sub_mag(&self.mag, &o.mag)),
        }
    }
    pub fn sub(&self, o: &Int) -> Int {
        self.add(&o.neg())
    }
    pub fn mul(&self, o: &Int) -> Int {
        Int::make(self.neg != o.neg, mul_mag(&self.mag, &o.mag))
    }
    /// Quotient toward zero, remainder with the sign of `self`. `o` is not zero.
    pub fn divrem(&self, o: &Int) -> (Int, Int) {
        assert!(!o.is_zero(), "division by zero");
        let (q, r) = divrem_mag(&self.mag, &o.mag);
        (Int::make(self.neg != o.neg, q), Int::make(self.neg, r))
    }
    pub fn div(&self, o: &Int) -> Int {
        self.divrem(o).0
    }
    pub fn rem(&self, o: &Int) -> Int {
        self.divrem(o).1
    }
    pub fn gcd(&self, o: &Int) -> Int {
        let mut x = self.abs();
        let mut y = o.abs();
        while !y.is_zero() {
            let r = x.rem(&y);
            x = std::mem::replace(&mut y, r);
        }
        x
    }
    pub fn bit_length(&self) -> usize {
        match self.mag.last() {
            None => 0,
            Some(top) => self.mag.len() * 32 - top.leading_zeros() as usize,
        }
    }
    pub fn shl(&self, bits: usize) -> Int {
        if self.is_zero() {
            return Int::zero();
        }
        let mut mag = vec![0u32; bits / 32];
        mag.extend(shl_small(&self.mag, (bits % 32) as u32));
        Int::make(self.neg, mag)
    }
    /// Shifts the magnitude; only used for positive numbers.
    pub fn shr(&self, bits: usize) -> Int {
        let skip = bits / 32;
        if skip >= self.mag.len() {
            return Int::zero();
        }
        let s = (bits % 32) as u32;
        let a = &self.mag[skip..];
        let mag = (0..a.len())
            .map(|i| {
                let high = if s == 0 || i + 1 >= a.len() { 0 } else { a[i + 1] << (32 - s) };
                (a[i] >> s) | high
            })
            .collect();
        Int::make(self.neg, mag)
    }
    pub fn pow10(exponent: usize) -> Int {
        let mut result = vec![1u32];
        let mut rest = exponent;
        // Square and multiply keeps large powers quick.
        let mut factor = vec![10u32];
        while rest > 0 {
            if rest & 1 == 1 {
                result = mul_mag(&result, &factor);
            }
            rest >>= 1;
            if rest > 0 {
                factor = mul_mag(&factor, &factor);
            }
        }
        Int::make(false, result)
    }
    pub fn pow(&self, mut exponent: u32) -> Int {
        let mut result = Int::one();
        let mut factor = self.clone();
        while exponent > 0 {
            if exponent & 1 == 1 {
                result = result.mul(&factor);
            }
            exponent >>= 1;
            if exponent > 0 {
                factor = factor.mul(&factor);
            }
        }
        result
    }
    /// The square root rounded down; `self` is not negative.
    pub fn isqrt(&self) -> Int {
        if cmp_mag(&self.mag, &[2]) == Ordering::Less {
            return self.clone();
        }
        let mut low = Int::one().shl(self.bit_length().div_ceil(2));
        let mut next = low.add(&self.div(&low)).shr(1);
        while next < low {
            low = next;
            next = low.add(&self.div(&low)).shr(1);
        }
        low
    }
    /// Parses decimal digits without a sign.
    pub fn from_digits(text: &str) -> Option<Int> {
        if text.is_empty() || !text.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
        let mut mag: Vec<u32> = Vec::new();
        for chunk in text.as_bytes().chunks(9) {
            let value = chunk.iter().fold(0u64, |v, b| v * 10 + (b - b'0') as u64);
            let scale = 10u64.pow(chunk.len() as u32);
            let mut carry = value;
            for limb in mag.iter_mut() {
                let t = *limb as u64 * scale + carry;
                *limb = t as u32;
                carry = t >> 32;
            }
            while carry > 0 {
                mag.push(carry as u32);
                carry >>= 32;
            }
        }
        Some(Int::make(false, mag))
    }
    /// The decimal digits of the magnitude.
    pub fn digits(&self) -> String {
        if self.is_zero() {
            return "0".into();
        }
        let mut parts = Vec::new();
        let mut rest = self.mag.clone();
        while !rest.is_empty() {
            let (q, r) = divrem_small(&rest, 1_000_000_000);
            parts.push(r);
            rest = q;
        }
        let mut out = parts.pop().unwrap().to_string();
        for part in parts.iter().rev() {
            out.push_str(&format!("{part:09}"));
        }
        out
    }
    pub fn to_u64(&self) -> Option<u64> {
        if self.neg || self.mag.len() > 2 {
            return None;
        }
        Some(self.mag.first().copied().unwrap_or(0) as u64 | (self.mag.get(1).copied().unwrap_or(0) as u64) << 32)
    }
    pub fn to_i64(&self) -> Option<i64> {
        let value = self.abs().to_u64()?;
        let value = i64::try_from(value).ok()?;
        Some(if self.neg { -value } else { value })
    }
    /// A close floating-point value, good enough to estimate a decimal length.
    pub fn log10_estimate(&self) -> f64 {
        let bits = self.bit_length();
        if bits == 0 {
            return 0.0;
        }
        let shift = bits.saturating_sub(62);
        let head = self.abs().shr(shift).to_u64().unwrap_or(1) as f64;
        head.log10() + shift as f64 * std::f64::consts::LOG10_2
    }
    /// The number of decimal digits of the magnitude (1 for zero).
    pub fn decimal_length(&self) -> usize {
        if self.is_zero() {
            return 1;
        }
        let guess = self.log10_estimate().floor() as usize + 1;
        let mag = self.abs();
        if mag >= Int::pow10(guess) {
            guess + 1
        } else if guess > 1 && mag < Int::pow10(guess - 1) {
            guess - 1
        } else {
            guess
        }
    }
}

impl From<u64> for Int {
    fn from(value: u64) -> Int {
        Int::make(false, vec![value as u32, (value >> 32) as u32])
    }
}
impl From<i64> for Int {
    fn from(value: i64) -> Int {
        let mut out = Int::from(value.unsigned_abs());
        out.neg = value < 0;
        out
    }
}
impl PartialOrd for Int {
    fn partial_cmp(&self, other: &Int) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}
impl Ord for Int {
    fn cmp(&self, other: &Int) -> Ordering {
        match (self.neg, other.neg) {
            (false, true) => Ordering::Greater,
            (true, false) => Ordering::Less,
            (false, false) => cmp_mag(&self.mag, &other.mag),
            (true, true) => cmp_mag(&other.mag, &self.mag),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::Int;

    fn random(seed: &mut u64, limbs: usize) -> Int {
        let mut mag = Vec::new();
        for _ in 0..limbs {
            *seed ^= *seed << 13;
            *seed ^= *seed >> 7;
            *seed ^= *seed << 17;
            // Extreme limbs exercise the correction steps of the division.
            mag.push(match *seed % 5 {
                0 => 0,
                1 => u32::MAX,
                2 => 0x8000_0000,
                _ => (*seed >> 16) as u32,
            });
        }
        Int::make(*seed & 1 == 1, mag)
    }

    #[test]
    fn division_gives_back_what_it_took() {
        let mut seed = 0x2545_F491_4F6C_DD1D;
        for round in 0..20_000 {
            let a = random(&mut seed, 1 + round % 9);
            let b = random(&mut seed, 1 + round % 5);
            if b.is_zero() {
                continue;
            }
            let (q, r) = a.divrem(&b);
            assert_eq!(q.mul(&b).add(&r), a);
            assert!(r.abs() < b.abs());
            assert!(r.is_zero() || r.is_neg() == a.is_neg());
        }
    }

    #[test]
    fn text_and_roots() {
        let big = Int::from(7u64).pow(900);
        assert_eq!(Int::from_digits(&big.digits()).unwrap(), big);
        assert_eq!(big.decimal_length(), big.digits().len());
        for n in [0usize, 1, 9, 10, 18, 19, 20, 99, 100, 1000] {
            assert_eq!(Int::pow10(n).decimal_length(), n + 1);
            assert_eq!(Int::pow10(n).sub(&Int::one()).decimal_length(), n.max(1));
        }
        let root = big.isqrt();
        assert!(root.mul(&root) <= big && root.add(&Int::one()).mul(&root.add(&Int::one())) > big);
    }
}
