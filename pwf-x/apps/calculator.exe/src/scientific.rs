//! The scientific mode, a port of `scientific.js`: operator precedence,
//! parentheses, and functions, as the engine of the Windows calculator behaves.

use crate::functions::{self as f, Angle};
use crate::machine::*;
use crate::rational::{Calc, CalcError, Rational};

pub const DIGITS: usize = 32;
const DEPTH_LIMIT: usize = 100;

/// The rank of an operator: higher binds tighter.
fn rank(symbol: &str) -> u8 {
    match symbol {
        "+" | "-" => 2,
        "*" | "/" | "mod" => 3,
        _ => 4,
    }
}

fn operate(symbol: &str, a: &Rational, b: &Rational) -> Calc {
    match symbol {
        "+" => a.add(b),
        "-" => a.sub(b),
        "*" => a.mul(b),
        "/" => a.div(b),
        "mod" => f::modulo(a, b),
        "pow" => f::power(a, b),
        "root" => f::root(a, b),
        _ => f::logarithm_base(a, b),
    }
}

fn operator_name(key: &str) -> Option<&'static str> {
    Some(match key {
        "plus" => "+",
        "minus" => "-",
        "multiply" => "*",
        "divide" => "/",
        "mod" => "mod",
        "power" => "pow",
        "yroot" => "root",
        "logbase" => "logbase",
        _ => return None,
    })
}

type Trigonometry = fn(&Rational, Angle) -> Calc;

fn reciprocal(x: &Rational) -> Calc {
    Rational::one().div(x)
}

fn trigonometry(name: &str) -> Option<Trigonometry> {
    Some(match name {
        "sin" => f::sine,
        "cos" => f::cosine,
        "tan" => f::tangent,
        "sec" => f::secant,
        "csc" => f::cosecant,
        "cot" => f::cotangent,
        "asin" => f::arc_sine,
        "acos" => f::arc_cosine,
        "atan" => f::arc_tangent,
        "asec" => |x, u| f::arc_cosine(&reciprocal(x)?, u),
        "acsc" => |x, u| f::arc_sine(&reciprocal(x)?, u),
        "acot" => |x, u| f::arc_tangent(&reciprocal(x)?, u),
        _ => return None,
    })
}

fn function(name: &str) -> Option<fn(&Rational) -> Calc> {
    Some(match name {
        "reciprocal" => reciprocal,
        "square" => |x| x.mul(x),
        "cube" => |x| x.mul(x)?.mul(x),
        "sqrt" => |x| x.sqrt(),
        "cuberoot" => |x| f::root(x, &Rational::integer(3)),
        "abs" => f::absolute,
        "factorial" => f::factorial,
        "pow10" => |x| f::power(&Rational::integer(10), x),
        "pow2" => |x| f::power(&Rational::integer(2), x),
        "powe" => f::exponential,
        "log" => f::logarithm10,
        "ln" => f::natural_logarithm,
        "sinh" => f::hyperbolic_sine,
        "cosh" => f::hyperbolic_cosine,
        "tanh" => f::hyperbolic_tangent,
        "sech" => f::hyperbolic_secant,
        "csch" => f::hyperbolic_cosecant,
        "coth" => f::hyperbolic_cotangent,
        "asinh" => f::arc_hyperbolic_sine,
        "acosh" => f::arc_hyperbolic_cosine,
        "atanh" => f::arc_hyperbolic_tangent,
        "asech" => |x| f::arc_hyperbolic_cosine(&reciprocal(x)?),
        "acsch" => |x| f::arc_hyperbolic_sine(&reciprocal(x)?),
        "acoth" => |x| f::arc_hyperbolic_tangent(&reciprocal(x)?),
        "floor" => f::floor,
        "ceil" => f::ceiling,
        "dms" => |x| f::sexagesimal(x, false),
        "degrees" => |x| f::sexagesimal(x, true),
        "negate" => |x| Ok(x.neg()),
        _ => return None,
    })
}

#[derive(Clone, Default)]
struct Level {
    operands: Vec<Rational>,
    operators: Vec<&'static str>,
    tokens: Vec<Token>,
}

impl Level {
    fn reduce(&mut self) -> Calc<(&'static str, Rational)> {
        let symbol = self.operators.pop().expect("operator");
        let b = self.operands.pop().expect("right");
        let a = self.operands.pop().expect("left");
        self.operands.push(operate(symbol, &a, &b)?);
        Ok((symbol, b))
    }
}

#[derive(Clone, Copy, PartialEq)]
enum Phase {
    Typing,
    Result,
    Pending,
}

#[derive(Clone)]
struct Before {
    levels: Vec<Level>,
    value: Rational,
    term: Token,
}

#[derive(Clone)]
struct State {
    levels: Vec<Level>,
    phase: Phase,
    entry: String,
    /// The typed power of ten: sign and digits.
    exponent: Option<(char, String)>,
    value: Rational,
    term: Option<Token>,
    ready: bool,
    closed: bool,
    before: Option<Before>,
    done: bool,
    finished: Vec<Token>,
    repeat: Option<(&'static str, Rational)>,
    error: Option<CalcError>,
}

impl State {
    fn new() -> State {
        State {
            levels: vec![Level::default()],
            phase: Phase::Result,
            entry: "0".into(),
            exponent: None,
            value: Rational::zero(),
            term: None,
            ready: false,
            closed: false,
            before: None,
            done: false,
            finished: Vec::new(),
            repeat: None,
            error: None,
        }
    }
}

fn number(value: Rational) -> Token {
    Token::Num(Value::Number(value))
}

pub struct Scientific {
    state: State,
    memory: Vec<Rational>,
    history: Vec<HistoryItem>,
    pub angle: Angle,
    pub exponent_notation: bool,
    random: Box<dyn FnMut() -> String>,
}

/// 32 decimals from a small generator; not for secrets.
fn clock_random() -> Box<dyn FnMut() -> String> {
    let mut seed = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos() as u64)
        .unwrap_or(1)
        | 1;
    Box::new(move || {
        (0..4)
            .map(|_| {
                // SplitMix64
                seed = seed.wrapping_add(0x9E37_79B9_7F4A_7C15);
                let mut z = seed;
                z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
                z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
                format!("{:08}", (z ^ (z >> 31)) % 100_000_000)
            })
            .collect()
    })
}

impl Default for Scientific {
    fn default() -> Scientific {
        Scientific {
            state: State::new(),
            memory: Vec::new(),
            history: Vec::new(),
            angle: Angle::Deg,
            exponent_notation: false,
            random: clock_random(),
        }
    }
}

impl Scientific {
    pub fn with_random(random: Box<dyn FnMut() -> String>) -> Scientific {
        Scientific { random, ..Scientific::default() }
    }

    fn typed(&self) -> Rational {
        let power = self.state.exponent.as_ref().map(|(sign, digits)| {
            format!("{sign}{}", if digits.is_empty() { "0" } else { digits })
        });
        parse_entry(&self.state.entry, power.as_deref()).unwrap_or_else(|_| Rational::zero())
    }
    fn entry_text(&self) -> String {
        match &self.state.exponent {
            Some((sign, digits)) => format!(
                "{}{}e{sign}{}",
                self.state.entry,
                if self.state.entry.contains('.') { "" } else { "." },
                if digits.is_empty() { "0" } else { digits }
            ),
            None => self.state.entry.clone(),
        }
    }
    fn current(&self) -> Rational {
        match self.state.phase {
            Phase::Typing => self.typed(),
            Phase::Pending => self.state.levels.last().and_then(|l| l.operands.last()).cloned().unwrap_or_else(Rational::zero),
            Phase::Result => self.state.value.clone(),
        }
    }
    fn term(&self) -> Token {
        self.state.term.clone().unwrap_or_else(|| number(self.current()))
    }
    fn clear(&mut self) {
        self.state = State::new();
    }
    fn fail(&mut self, error: CalcError, tokens: Vec<Token>) {
        self.state = State::new();
        self.state.error = Some(error);
        self.state.done = true;
        self.state.finished = tokens;
    }
    fn reopen(&mut self) {
        if !self.state.done {
            return;
        }
        let value = self.state.value.clone();
        let repeat = self.state.repeat.clone();
        self.state = State::new();
        self.state.value = value;
        self.state.repeat = repeat;
        self.state.ready = true;
    }
    fn show(&mut self, value: Rational, source: Option<Token>) {
        let s = &mut self.state;
        s.phase = Phase::Result;
        s.value = value;
        s.term = source;
        s.exponent = None;
        s.ready = true;
        s.closed = false;
    }

    fn operator(&mut self, symbol: &'static str) {
        if self.state.error.is_some() {
            return;
        }
        self.reopen();
        self.state.repeat = None;
        if self.state.phase == Phase::Pending {
            // A second operator replaces the first: go back and apply the new one.
            if let Some(before) = self.state.before.clone() {
                self.state.levels = before.levels;
                self.state.phase = Phase::Result;
                self.state.value = before.value;
                self.state.term = Some(before.term);
            }
        }
        let operand = self.current();
        let source = self.term();
        let before = Before { levels: self.state.levels.clone(), value: operand.clone(), term: source.clone() };
        let tokens = self.expression_tokens();
        let level = self.state.levels.last_mut().expect("level");
        level.tokens.push(source);
        level.operands.push(operand);
        while level.operators.last().is_some_and(|top| rank(top) >= rank(symbol)) {
            if let Err(error) = level.reduce() {
                self.fail(error, tokens);
                return;
            }
        }
        level.operators.push(symbol);
        level.tokens.push(Token::Op(symbol));
        let s = &mut self.state;
        s.phase = Phase::Pending;
        s.term = None;
        s.exponent = None;
        s.ready = false;
        s.closed = false;
        s.before = Some(before);
    }

    /// A number typed or chosen right after ")" is multiplied with it.
    fn begin_number(&mut self) {
        if self.state.error.is_some() {
            self.clear();
        }
        self.reopen();
        if self.state.closed {
            self.operator("*");
        }
    }

    fn start_typing(&mut self) {
        self.begin_number();
        let s = &mut self.state;
        s.phase = Phase::Typing;
        s.entry = "0".into();
        s.exponent = None;
        s.term = None;
        s.ready = true;
    }

    fn digit(&mut self, figure: char) {
        if !figure.is_ascii_digit() {
            return;
        }
        if self.state.phase == Phase::Typing && !self.state.done {
            if let Some((_, digits)) = &mut self.state.exponent {
                let next = format!("{digits}{figure}").trim_start_matches('0').to_string();
                if next.len() <= 4 {
                    *digits = next;
                }
                return;
            }
        } else {
            self.start_typing();
        }
        let s = &mut self.state;
        if s.entry == "0" {
            s.entry = figure.to_string();
        } else if s.entry == "-0" {
            s.entry = format!("-{figure}");
        } else if count_digits(&s.entry) < DIGITS {
            s.entry.push(figure);
        }
    }

    fn decimal(&mut self) {
        if self.state.phase != Phase::Typing || self.state.done {
            self.start_typing();
        }
        if self.state.exponent.is_none() && !self.state.entry.contains('.') {
            self.state.entry.push('.');
        }
    }

    fn exponent_entry(&mut self) {
        if self.state.error.is_some() || self.state.phase != Phase::Typing || self.state.exponent.is_some() || self.typed().is_zero() {
            return;
        }
        self.state.exponent = Some(('+', String::new()));
    }

    fn open_parenthesis(&mut self) {
        if self.state.error.is_some() {
            return;
        }
        if self.state.done {
            self.clear();
        }
        if self.state.ready && self.state.phase != Phase::Pending {
            self.operator("*");
        }
        if self.state.error.is_some() || self.state.levels.len() > DEPTH_LIMIT {
            return;
        }
        let s = &mut self.state;
        s.levels.push(Level::default());
        s.phase = Phase::Result;
        s.value = Rational::zero();
        s.term = None;
        s.exponent = None;
        s.ready = false;
        s.closed = false;
    }

    fn close_parenthesis(&mut self) {
        if self.state.error.is_some() || self.state.done || self.state.levels.len() == 1 {
            return;
        }
        let operand = self.current();
        let source = self.term();
        let tokens = self.expression_tokens();
        let level = self.state.levels.last_mut().expect("level");
        level.tokens.push(source);
        level.operands.push(operand);
        while !level.operators.is_empty() {
            if let Err(error) = level.reduce() {
                self.fail(error, tokens);
                return;
            }
        }
        let level = self.state.levels.pop().expect("level");
        let value = level.operands[0].clone();
        self.show(value, Some(Token::Group(level.tokens)));
        self.state.closed = true;
    }

    fn expression_tokens(&self) -> Vec<Token> {
        if self.state.done {
            return self.state.finished.clone();
        }
        let mut tokens = Vec::new();
        for (index, level) in self.state.levels.iter().enumerate() {
            if index > 0 {
                tokens.push(Token::Paren);
            }
            tokens.extend(level.tokens.iter().cloned());
        }
        if self.state.phase == Phase::Result {
            tokens.extend(self.state.term.clone());
        }
        tokens
    }

    fn finish(&mut self, tokens: Vec<Token>, value: Rational) {
        self.history.insert(0, HistoryItem { expression: tokens.clone(), result: Value::Number(value.clone()) });
        self.history.truncate(HISTORY_LIMIT);
        self.show(value, None);
        self.state.levels = vec![Level::default()];
        self.state.done = true;
        self.state.finished = tokens;
        self.state.ready = true;
    }

    fn repeat_on(&mut self, start: Token, left: Rational, symbol: &'static str, operand: Rational) {
        let tokens = self.expression_tokens();
        match operate(symbol, &left, &operand) {
            Ok(value) => self.finish(vec![start, Token::Op(symbol), number(operand), Token::Equals], value),
            Err(error) => self.fail(error, tokens),
        }
    }

    fn equals(&mut self) {
        if self.state.error.is_some() {
            self.clear();
            return;
        }
        if self.state.done {
            let left = self.current();
            match self.state.repeat.clone() {
                None => self.finish(vec![number(left.clone()), Token::Equals], left),
                Some((symbol, operand)) => self.repeat_on(number(left.clone()), left, symbol, operand),
            }
            return;
        }
        while self.state.levels.len() > 1 && self.state.error.is_none() {
            self.close_parenthesis();
        }
        if self.state.error.is_some() {
            return;
        }
        let operand = self.current();
        let source = self.term();
        let empty = self.state.levels.last().is_some_and(|l| l.operators.is_empty());
        if empty {
            if let Some((symbol, right)) = self.state.repeat.clone() {
                self.repeat_on(source, operand, symbol, right);
                return;
            }
        }
        let tokens = self.expression_tokens();
        let level = self.state.levels.last_mut().expect("level");
        level.tokens.push(source);
        level.operands.push(operand);
        let mut last = None;
        while !level.operators.is_empty() {
            match level.reduce() {
                Ok(step) => last = Some(step),
                Err(error) => {
                    self.fail(error, tokens);
                    return;
                }
            }
        }
        let mut expression = level.tokens.clone();
        expression.push(Token::Equals);
        let value = level.operands[0].clone();
        self.state.repeat = last;
        self.finish(expression, value);
    }

    fn unary(&mut self, name: &str) {
        let trig = trigonometry(name);
        let plain = function(name);
        if self.state.error.is_some() || (trig.is_none() && plain.is_none()) {
            return;
        }
        let operand = self.current();
        let inner = if self.state.done { number(operand.clone()) } else { self.term() };
        let source = Token::Fn { name: name.into(), arg: Box::new(inner), unit: trig.map(|_| self.angle) };
        self.reopen();
        let tokens = self.expression_tokens();
        let value = match (trig, plain) {
            (Some(work), _) => work(&operand, self.angle),
            (None, Some(work)) => work(&operand),
            _ => return,
        };
        match value {
            Ok(value) => self.show(value, Some(source)),
            Err(error) => self.fail(error, tokens),
        }
    }

    fn toggle_sign(&mut self) {
        if self.state.error.is_some() {
            return;
        }
        if self.state.phase == Phase::Typing && !self.state.done {
            if let Some((sign, _)) = &mut self.state.exponent {
                *sign = if *sign == '+' { '-' } else { '+' };
            } else if self.state.entry != "0" {
                self.state.entry = match self.state.entry.strip_prefix('-') {
                    Some(rest) => rest.to_string(),
                    None => format!("-{}", self.state.entry),
                };
            }
            return;
        }
        if !self.current().is_zero() {
            self.unary("negate");
        }
    }

    fn backspace(&mut self) {
        if self.state.error.is_some() {
            self.clear();
            return;
        }
        if self.state.done {
            self.reopen();
            self.state.repeat = None;
            return;
        }
        if self.state.phase != Phase::Typing {
            return;
        }
        if let Some((_, digits)) = &mut self.state.exponent {
            if digits.pop().is_none() {
                self.state.exponent = None;
            }
            return;
        }
        self.state.entry.pop();
        if matches!(self.state.entry.as_str(), "" | "-" | "-0") {
            self.state.entry = "0".into();
        }
    }

    fn clear_entry(&mut self) {
        if self.state.error.is_some() || self.state.done {
            self.clear();
            return;
        }
        let s = &mut self.state;
        s.phase = Phase::Typing;
        s.entry = "0".into();
        s.exponent = None;
        s.term = None;
        s.ready = true;
        s.closed = false;
    }

    fn take(&mut self, value: Rational) {
        self.begin_number();
        self.show(value, None);
    }

    fn constant(&mut self, name: &str) {
        let value = match name {
            "pi" => f::pi(),
            "euler" => f::euler(),
            _ => Rational::parse(&format!("0.{}", (self.random)())),
        };
        if let Ok(value) = value {
            self.take(value);
        }
    }

    fn commit(&mut self) {
        if self.state.phase == Phase::Typing {
            let value = self.current();
            self.show(value, None);
        }
    }

    fn change_memory(&mut self, index: usize, subtract: bool) {
        if self.state.error.is_some() {
            return;
        }
        let operand = self.current();
        self.commit();
        let work = |a: &Rational| if subtract { a.sub(&operand) } else { a.add(&operand) };
        if self.memory.is_empty() {
            if let Ok(value) = work(&Rational::zero()) {
                self.memory.push(value);
            }
            return;
        }
        if index >= self.memory.len() {
            return;
        }
        let tokens = self.expression_tokens();
        match work(&self.memory[index]) {
            Ok(value) => self.memory[index] = value,
            Err(error) => self.fail(error, tokens),
        }
    }
}

impl Machine for Scientific {
    fn press(&mut self, key: &str) {
        if let Some(figure) = key.strip_prefix("digit:") {
            if let Some(figure) = figure.chars().next() {
                self.digit(figure);
            }
            return;
        }
        if let Some(symbol) = operator_name(key) {
            self.operator(symbol);
            return;
        }
        match key {
            "decimal" => self.decimal(),
            "exponentEntry" => self.exponent_entry(),
            "openParenthesis" => self.open_parenthesis(),
            "closeParenthesis" => self.close_parenthesis(),
            "equals" => self.equals(),
            "negate" => self.toggle_sign(),
            "backspace" => self.backspace(),
            "clearEntry" => self.clear_entry(),
            "clear" => self.clear(),
            "pi" | "euler" | "rand" => self.constant(key),
            "angle" => self.angle = self.angle.next(),
            "angleDeg" => self.angle = Angle::Deg,
            "angleRad" => self.angle = Angle::Rad,
            "angleGrad" => self.angle = Angle::Grad,
            "fe" => {
                if self.state.error.is_none() {
                    self.commit();
                    self.exponent_notation = !self.exponent_notation;
                }
            }
            "memoryStore" => {
                if self.state.error.is_none() {
                    let value = self.current();
                    self.memory.insert(0, value);
                    self.memory.truncate(MEMORY_LIMIT);
                    self.commit();
                }
            }
            "memoryAdd" => self.change_memory(0, false),
            "memorySubtract" => self.change_memory(0, true),
            "memoryRecall" => self.memory_recall_at(0),
            "memoryClear" => self.memory.clear(),
            "historyClear" => self.history.clear(),
            name => self.unary(name),
        }
    }
    fn view(&self) -> View {
        let error = self.state.error;
        View {
            error,
            entry: (error.is_none() && self.state.phase == Phase::Typing).then(|| self.entry_text()),
            value: error.is_none().then(|| Value::Number(self.current())),
            expression: self.expression_tokens(),
            parentheses: self.state.levels.len() - 1,
            style: Style { precision: DIGITS, exponential: self.exponent_notation, ..Style::default() },
        }
    }
    fn memory(&self) -> Vec<Value> {
        self.memory.iter().cloned().map(Value::Number).collect()
    }
    fn history(&self) -> &[HistoryItem] {
        &self.history
    }
    fn memory_add_at(&mut self, index: usize, subtract: bool) {
        self.change_memory(index, subtract);
    }
    fn memory_recall_at(&mut self, index: usize) {
        if let Some(value) = self.memory.get(index).cloned() {
            self.take(value);
        }
    }
    fn memory_remove(&mut self, index: usize) {
        if index < self.memory.len() {
            self.memory.remove(index);
        }
    }
    fn history_recall(&mut self, index: usize) {
        let Some(item) = self.history.get(index) else { return };
        let Value::Number(result) = item.result.clone() else { return };
        let expression = item.expression.clone();
        self.state = State::new();
        self.state.value = result;
        self.state.done = true;
        self.state.finished = expression;
        self.state.ready = true;
    }
    fn paste(&mut self, text: &str) -> bool {
        let Ok(value) = Rational::parse(text) else { return false };
        if !is_plain_number(text, DIGITS) {
            self.take(value);
            return true;
        }
        self.start_typing();
        self.state.entry = text.to_string();
        true
    }
}
