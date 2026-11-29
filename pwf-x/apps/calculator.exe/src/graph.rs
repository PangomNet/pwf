//! The graphing engine, a port of `graph-math.js`: its own parser (typed text
//! never runs as code), curve sampling, and special points.

use std::collections::{BTreeSet, HashMap};

#[derive(Debug, Clone, PartialEq)]
pub struct EquationError {
    /// "empty", "syntax", "name", "form", or "long".
    pub code: &'static str,
    pub at: String,
}

fn fail<T>(code: &'static str, at: &str) -> Result<T, EquationError> {
    Err(EquationError { code, at: at.to_string() })
}

type Unary = fn(f64) -> f64;

fn js_sign(x: f64) -> f64 {
    if x > 0.0 {
        1.0
    } else if x < 0.0 {
        -1.0
    } else {
        x
    }
}
/// Math.round: halves go toward positive infinity.
fn js_round(x: f64) -> f64 {
    let down = x.floor();
    if x - down >= 0.5 {
        down + 1.0
    } else {
        down
    }
}

fn function(name: &str) -> Option<Unary> {
    Some(match name {
        "sin" => f64::sin,
        "cos" => f64::cos,
        "tan" => f64::tan,
        "sec" => |x| 1.0 / x.cos(),
        "csc" => |x| 1.0 / x.sin(),
        "cot" => |x| x.cos() / x.sin(),
        "asin" | "arcsin" => f64::asin,
        "acos" | "arccos" => f64::acos,
        "atan" | "arctan" => f64::atan,
        "sinh" => f64::sinh,
        "cosh" => f64::cosh,
        "tanh" => f64::tanh,
        "asinh" => f64::asinh,
        "acosh" => f64::acosh,
        "atanh" => f64::atanh,
        "sqrt" => f64::sqrt,
        "cbrt" => f64::cbrt,
        "abs" => f64::abs,
        "exp" => f64::exp,
        "ln" => f64::ln,
        "log" => f64::log10,
        "floor" => f64::floor,
        "ceil" => f64::ceil,
        "round" => js_round,
        "sign" => js_sign,
        _ => return None,
    })
}

fn constant(name: &str) -> Option<f64> {
    use std::f64::consts::{E, PI, TAU};
    Some(match name {
        "pi" | "π" => PI,
        "e" => E,
        "tau" => TAU,
        _ => return None,
    })
}

/// Longest first, so "asinh" wins over "asin" and "e" comes last.
const NAMES: [&str; 33] = [
    "arcsin", "arccos", "arctan", "asinh", "acosh", "atanh", "floor", "round", "asin", "acos", "atan", "sinh", "cosh", "tanh", "sqrt",
    "cbrt", "ceil", "sign", "sin", "cos", "tan", "sec", "csc", "cot", "abs", "exp", "log", "tau", "ln", "pi", "π", "e", "e",
];

const MAX_LENGTH: usize = 300;
const MAX_DEPTH: usize = 60;

#[derive(Clone, Debug, PartialEq)]
enum Lexeme {
    Number(f64),
    Function(&'static str),
    Constant(&'static str),
    Variable(char),
    Symbol(char),
}

impl Lexeme {
    fn label(&self) -> String {
        match self {
            Lexeme::Number(n) => n.to_string(),
            Lexeme::Function(n) | Lexeme::Constant(n) => n.to_string(),
            Lexeme::Variable(c) | Lexeme::Symbol(c) => c.to_string(),
        }
    }
}

/// A word such as "sen" is a typing mistake, not s × e × n.
fn check_words(text: &str) -> Result<(), EquationError> {
    for word in text.to_lowercase().split(|c: char| !c.is_ascii_lowercase()).filter(|w| w.len() >= 3) {
        let mut rest = word;
        let (mut loose, mut unknown) = (0, 0);
        while let Some(first) = rest.chars().next() {
            if let Some(name) = NAMES.iter().find(|n| rest.starts_with(**n)) {
                if *name != "e" {
                    rest = &rest[name.len()..];
                    continue;
                }
            }
            if !"xy".contains(first) {
                loose += 1;
            }
            if !"xye".contains(first) {
                unknown += 1;
            }
            rest = &rest[first.len_utf8()..];
        }
        if unknown > 0 && loose > 1 {
            return fail("name", word);
        }
    }
    Ok(())
}

fn tokenize(source: &str) -> Result<Vec<Lexeme>, EquationError> {
    let text: String = source
        .chars()
        .map(|c| match c {
            '−' => "-".to_string(),
            '×' | '·' => "*".to_string(),
            '÷' => "/".to_string(),
            '²' => "^2".to_string(),
            '³' => "^3".to_string(),
            '√' => "sqrt".to_string(),
            other => other.to_string(),
        })
        .collect();
    check_words(&text)?;
    let chars: Vec<char> = text.chars().collect();
    let mut out = Vec::new();
    let mut i = 0;
    let digit = |i: usize| chars.get(i).is_some_and(char::is_ascii_digit);
    while i < chars.len() {
        let c = chars[i];
        if c.is_whitespace() {
            i += 1;
            continue;
        }
        let mark = |i: usize| matches!(chars.get(i), Some('.' | ','));
        if c.is_ascii_digit() || (mark(i) && digit(i + 1)) {
            let mut number = String::new();
            while digit(i) {
                number.push(chars[i]);
                i += 1;
            }
            if mark(i) {
                number.push('.');
                i += 1;
                while digit(i) {
                    number.push(chars[i]);
                    i += 1;
                }
            }
            let Ok(value) = number.parse() else { return fail("syntax", &number) };
            out.push(Lexeme::Number(value));
            continue;
        }
        let rest: String = chars[i..chars.len().min(i + 6)].iter().collect::<String>().to_lowercase();
        if let Some(name) = NAMES.iter().find(|n| rest.starts_with(**n)) {
            out.push(if function(name).is_some() { Lexeme::Function(name) } else { Lexeme::Constant(name) });
            i += name.chars().count();
            continue;
        }
        if c.is_ascii_alphabetic() {
            out.push(Lexeme::Variable(c.to_ascii_lowercase()));
        } else if "+-*/^()|!=".contains(c) {
            out.push(Lexeme::Symbol(c));
        } else {
            return fail("syntax", &c.to_string());
        }
        i += 1;
    }
    Ok(out)
}

pub enum Node {
    Number(f64),
    Variable(char),
    Negate(Box<Node>),
    Add(Box<Node>, Box<Node>),
    Subtract(Box<Node>, Box<Node>),
    Multiply(Box<Node>, Box<Node>),
    Divide(Box<Node>, Box<Node>),
    Power(Box<Node>, Box<Node>),
    Factorial(Box<Node>),
    Apply(Unary, Box<Node>),
}

/// A real power; negative numbers have odd roots, such as x^(1/3).
fn raise(base: f64, exponent: f64) -> f64 {
    if base >= 0.0 || exponent.fract() == 0.0 {
        return base.powf(exponent);
    }
    for denominator in (3..=15).step_by(2) {
        let numerator = exponent * denominator as f64;
        if (numerator - js_round(numerator)).abs() < 1e-9 {
            let sign = if js_round(numerator) % 2.0 != 0.0 { -1.0 } else { 1.0 };
            return sign * (-base).powf(exponent);
        }
    }
    f64::NAN
}

impl Node {
    fn run(&self, scope: &dyn Fn(char) -> f64) -> f64 {
        match self {
            Node::Number(v) => *v,
            Node::Variable(c) => scope(*c),
            Node::Negate(a) => -a.run(scope),
            Node::Add(a, b) => a.run(scope) + b.run(scope),
            Node::Subtract(a, b) => a.run(scope) - b.run(scope),
            Node::Multiply(a, b) => a.run(scope) * b.run(scope),
            Node::Divide(a, b) => a.run(scope) / b.run(scope),
            Node::Power(a, b) => raise(a.run(scope), b.run(scope)),
            Node::Factorial(a) => {
                let value = a.run(scope);
                if value < 0.0 || value.fract() != 0.0 || value > 170.0 {
                    f64::NAN
                } else {
                    (2..=value as u32).fold(1.0, |p, k| p * k as f64)
                }
            }
            Node::Apply(work, a) => work(a.run(scope)),
        }
    }
}

struct Parser {
    tokens: Vec<Lexeme>,
    position: usize,
    depth: usize,
    bars: usize,
    variables: BTreeSet<char>,
}

type Parsed = Result<Node, EquationError>;

impl Parser {
    fn peek(&self) -> Option<&Lexeme> {
        self.tokens.get(self.position)
    }
    fn take(&mut self, symbol: char) -> bool {
        if self.peek() == Some(&Lexeme::Symbol(symbol)) {
            self.position += 1;
            true
        } else {
            false
        }
    }
    fn starts_operand(&self) -> bool {
        match self.peek() {
            Some(Lexeme::Number(_) | Lexeme::Constant(_) | Lexeme::Variable(_) | Lexeme::Function(_) | Lexeme::Symbol('(')) => true,
            Some(Lexeme::Symbol('|')) => self.bars == 0,
            _ => false,
        }
    }
    /// Counts how deep the expression nests, so no input can overflow the stack.
    fn deeper(&mut self) -> Result<(), EquationError> {
        self.depth += 1;
        if self.depth > MAX_DEPTH {
            return fail("long", "");
        }
        Ok(())
    }
    fn sum(&mut self) -> Parsed {
        self.deeper()?;
        let mut left = self.product()?;
        loop {
            if self.take('+') {
                left = Node::Add(Box::new(left), Box::new(self.product()?));
            } else if self.take('-') {
                left = Node::Subtract(Box::new(left), Box::new(self.product()?));
            } else {
                break;
            }
        }
        self.depth -= 1;
        Ok(left)
    }
    fn product(&mut self) -> Parsed {
        let mut left = self.signed()?;
        loop {
            let times = self.take('*');
            let over = !times && self.take('/');
            if !times && !over && !self.starts_operand() {
                return Ok(left);
            }
            let right = self.signed()?;
            left = if over { Node::Divide(Box::new(left), Box::new(right)) } else { Node::Multiply(Box::new(left), Box::new(right)) };
        }
    }
    fn signed(&mut self) -> Parsed {
        // Long runs of signs would otherwise recurse without limit.
        let mut negative = false;
        loop {
            if self.take('-') {
                negative = !negative;
            } else if !self.take('+') {
                break;
            }
        }
        let value = self.powered()?;
        Ok(if negative { Node::Negate(Box::new(value)) } else { value })
    }
    fn powered(&mut self) -> Parsed {
        let mut base = self.operand()?;
        while self.take('!') {
            base = Node::Factorial(Box::new(base));
        }
        if !self.take('^') {
            return Ok(base);
        }
        self.deeper()?;
        let exponent = self.signed()?;
        self.depth -= 1;
        Ok(Node::Power(Box::new(base), Box::new(exponent)))
    }
    fn operand(&mut self) -> Parsed {
        let Some(token) = self.peek().cloned() else { return fail("syntax", "end") };
        self.position += 1;
        match token {
            Lexeme::Number(v) => Ok(Node::Number(v)),
            Lexeme::Constant(n) => Ok(Node::Number(constant(n).unwrap_or(f64::NAN))),
            Lexeme::Variable(c) => {
                self.variables.insert(c);
                Ok(Node::Variable(c))
            }
            Lexeme::Function(name) => {
                let Some(work) = function(name) else { return fail("syntax", name) };
                self.deeper()?;
                // sin^2(x) is the square of the sine.
                let exponent = if self.take('^') { Some(self.operand()?) } else { None };
                let inner = if self.peek() == Some(&Lexeme::Symbol('(')) { self.operand()? } else { self.signed()? };
                self.depth -= 1;
                let applied = Node::Apply(work, Box::new(inner));
                Ok(match exponent {
                    Some(power) => Node::Power(Box::new(applied), Box::new(power)),
                    None => applied,
                })
            }
            Lexeme::Symbol('(') => {
                let inner = self.sum()?;
                // A missing ")" at the very end is forgiven.
                if self.peek().is_some() && !self.take(')') {
                    return fail("syntax", ")");
                }
                Ok(inner)
            }
            Lexeme::Symbol('|') => {
                self.bars += 1;
                let inner = self.sum()?;
                self.bars -= 1;
                if !self.take('|') {
                    return fail("syntax", "|");
                }
                Ok(Node::Apply(f64::abs, Box::new(inner)))
            }
            other => fail("syntax", &other.label()),
        }
    }
}

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Axis {
    /// y = f(x)
    Y,
    /// x = f(y)
    X,
}

pub struct Equation {
    pub axis: Axis,
    pub parameters: Vec<char>,
    tree: Node,
}

impl Equation {
    pub fn evaluate(&self, input: f64, values: &HashMap<char, f64>) -> f64 {
        let own = if self.axis == Axis::Y { 'x' } else { 'y' };
        self.tree.run(&|name| if name == own { input } else { values.get(&name).copied().unwrap_or(f64::NAN) })
    }
}

pub fn compile(source: &str) -> Result<Equation, EquationError> {
    let text = source.trim();
    if text.is_empty() {
        return fail("empty", "");
    }
    if text.chars().count() > MAX_LENGTH {
        return fail("long", "");
    }
    let tokens = tokenize(text)?;
    let mut axis = Axis::Y;
    let mut body = tokens.clone();
    if let Some(equals) = tokens.iter().position(|t| *t == Lexeme::Symbol('=')) {
        let left = &tokens[..equals];
        body = tokens[equals + 1..].to_vec();
        if body.contains(&Lexeme::Symbol('=')) {
            return fail("form", "");
        }
        let is_name = |c: char| left.len() == 1 && left[0] == Lexeme::Variable(c);
        let function_of_x = left.iter().map(Lexeme::label).collect::<String>() == "f(x)";
        if is_name('x') {
            axis = Axis::X;
        } else if !is_name('y') && !function_of_x {
            return fail("form", "");
        }
    }
    let mut parser = Parser { tokens: body, position: 0, depth: 0, bars: 0, variables: BTreeSet::new() };
    let tree = parser.sum()?;
    if parser.position < parser.tokens.len() {
        let label = parser.tokens[parser.position].label();
        return fail("syntax", &label);
    }
    let own = if axis == Axis::Y { 'x' } else { 'y' };
    let solved = if axis == Axis::Y { 'y' } else { 'x' };
    if parser.variables.contains(&solved) {
        return fail("form", "");
    }
    let parameters = parser.variables.iter().copied().filter(|c| *c != own).collect();
    Ok(Equation { axis, parameters, tree })
}

/// Points of a curve, split where it jumps, such as at the poles of the tangent.
pub fn sample(f: &dyn Fn(f64) -> f64, from: f64, to: f64, count: usize, range: (f64, f64)) -> Vec<Vec<(f64, f64)>> {
    let mut segments = Vec::new();
    let mut segment: Vec<(f64, f64)> = Vec::new();
    let step = (to - from) / count as f64;
    let height = (range.1 - range.0).abs();
    let mut previous: Option<(f64, f64)> = None;
    let end = |segment: &mut Vec<(f64, f64)>, segments: &mut Vec<Vec<(f64, f64)>>| {
        if segment.len() > 1 {
            segments.push(std::mem::take(segment));
        }
        segment.clear();
    };
    for i in 0..=count {
        let x = from + i as f64 * step;
        let y = f(x);
        if !y.is_finite() {
            end(&mut segment, &mut segments);
            previous = None;
            continue;
        }
        if let Some((px, py)) = previous {
            if (y - py).abs() > height {
                // A steep part has its middle value between its ends; a pole does not.
                let middle = f((x + px) / 2.0);
                let (low, high) = if y < py { (y, py) } else { (py, y) };
                let quarter = (high - low) / 4.0;
                if !(middle > low + quarter && middle < high - quarter) {
                    end(&mut segment, &mut segments);
                }
            }
        }
        segment.push((x, y));
        previous = Some((x, y));
    }
    end(&mut segment, &mut segments);
    segments
}

fn bisect(f: &dyn Fn(f64) -> f64, a: f64, b: f64) -> f64 {
    let (mut low, mut high) = (a, b);
    let mut value_low = f(low);
    for _ in 0..80 {
        let middle = (low + high) / 2.0;
        let value = f(middle);
        if value == 0.0 {
            return middle;
        }
        if (value < 0.0) == (value_low < 0.0) {
            low = middle;
            value_low = value;
        } else {
            high = middle;
        }
    }
    (low + high) / 2.0
}

fn minimize(f: &dyn Fn(f64) -> f64, a: f64, b: f64) -> f64 {
    let ratio = (5f64.sqrt() - 1.0) / 2.0;
    let (mut low, mut high) = (a, b);
    for _ in 0..100 {
        let first = high - ratio * (high - low);
        let second = low + ratio * (high - low);
        if f(first) < f(second) {
            high = second;
        } else {
            low = first;
        }
    }
    (low + high) / 2.0
}

fn tidy(value: f64) -> f64 {
    // Ten significant digits.
    let rounded: f64 = format!("{value:.9e}").parse().unwrap_or(value);
    if rounded.abs() < 1e-9 {
        0.0
    } else {
        rounded
    }
}

#[derive(Default)]
pub struct Features {
    pub zeros: Vec<(f64, f64)>,
    pub minima: Vec<(f64, f64)>,
    pub maxima: Vec<(f64, f64)>,
    pub y_intercept: Option<f64>,
}

/// Zeros, the value at 0, and local lows and highs, found numerically.
pub fn analyze(f: &dyn Fn(f64) -> f64, from: f64, to: f64) -> Features {
    const STEPS: usize = 800;
    const LIMIT: usize = 12;
    let width = (to - from) / STEPS as f64;
    let mut found = Features::default();
    let add = |list: &mut Vec<(f64, f64)>, x: f64, y: f64| {
        if list.len() < LIMIT && !list.iter().any(|p| (p.0 - tidy(x)).abs() < width / 2.0) {
            list.push((tidy(x), tidy(y)));
        }
    };
    let points: Vec<(f64, f64)> = (0..=STEPS)
        .map(|i| {
            let x = tidy(from + i as f64 * width);
            (x, f(x))
        })
        .collect();
    for i in 0..STEPS {
        let (x, y) = points[i];
        let (next, value) = points[i + 1];
        if y == 0.0 {
            add(&mut found.zeros, x, 0.0);
        } else if y.is_finite() && value.is_finite() && y * value < 0.0 {
            let at = bisect(f, x, next);
            // A pole also changes the sign, but the value there is not near zero.
            if f(at).abs() <= y.abs().min(value.abs()) {
                add(&mut found.zeros, at, 0.0);
            }
        }
    }
    if points[STEPS].1 == 0.0 {
        add(&mut found.zeros, points[STEPS].0, 0.0);
    }
    for i in 1..STEPS {
        let (before, here, after) = (points[i - 1].1, points[i].1, points[i + 1].1);
        if !(before.is_finite() && here.is_finite() && after.is_finite()) {
            continue;
        }
        let low = here < before && here < after;
        let high = here > before && here > after;
        if !low && !high {
            continue;
        }
        let mirrored = |x: f64| -f(x);
        let work: &dyn Fn(f64) -> f64 = if low { f } else { &mirrored };
        let at = minimize(work, points[i - 1].0, points[i + 1].0);
        let value = f(at);
        let at = if at.abs() < 1e-6 { 0.0 } else { at };
        add(if low { &mut found.minima } else { &mut found.maxima }, at, value);
        // A curve that only touches the axis has a zero without a sign change.
        if value.abs() < 1e-10 {
            add(&mut found.zeros, at, 0.0);
        }
    }
    let start = f(0.0);
    found.zeros.sort_by(|a, b| a.0.total_cmp(&b.0));
    found.y_intercept = start.is_finite().then(|| tidy(start));
    found
}

/// A spacing of 1, 2, or 5 times a power of ten for about that many grid lines.
pub fn grid_step(span: f64, lines: f64) -> f64 {
    let raw = span / lines;
    let power = 10f64.powf(raw.log10().floor());
    let factor = [1.0, 2.0, 5.0, 10.0].into_iter().find(|c| c * power >= raw).unwrap_or(10.0);
    factor * power
}
