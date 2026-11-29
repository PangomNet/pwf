//! The programmer mode, a port of `programmer.js`: whole numbers in two's
//! complement with a word size. Numbers are unsigned bit patterns.

use crate::machine::*;
use crate::rational::CalcError;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Word {
    Qword,
    Dword,
    Word,
    Byte,
}

impl Word {
    pub fn width(self) -> u32 {
        match self {
            Word::Qword => 64,
            Word::Dword => 32,
            Word::Word => 16,
            Word::Byte => 8,
        }
    }
    pub fn name(self) -> &'static str {
        match self {
            Word::Qword => "QWORD",
            Word::Dword => "DWORD",
            Word::Word => "WORD",
            Word::Byte => "BYTE",
        }
    }
    pub fn next(self) -> Word {
        match self {
            Word::Qword => Word::Dword,
            Word::Dword => Word::Word,
            Word::Word => Word::Byte,
            Word::Byte => Word::Qword,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ShiftMode {
    Arithmetic,
    Logical,
    Rotate,
    Carry,
}

pub fn mask(width: u32) -> u64 {
    u64::MAX >> (64 - width)
}
pub fn to_signed(bits: u64, width: u32) -> i64 {
    let spare = 64 - width;
    ((bits << spare) as i64) >> spare
}
fn wrap(value: i128, width: u32) -> u64 {
    value as u64 & mask(width)
}

/// A bit pattern as text: DEC shows the signed number, the others the bits.
pub fn digits_of(bits: u64, base: u32, width: u32) -> String {
    match base {
        10 => to_signed(bits, width).to_string(),
        16 => format!("{bits:X}"),
        8 => format!("{bits:o}"),
        _ => format!("{bits:b}"),
    }
}

type Calc = Result<u64, CalcError>;

fn divide(a: u64, b: u64, width: u32, remainder: bool) -> Calc {
    if b == 0 {
        return Err(if a == 0 { CalcError::Undefined } else { CalcError::DivideByZero });
    }
    let x = to_signed(a, width) as i128;
    let y = to_signed(b, width) as i128;
    Ok(wrap(if remainder { x % y } else { x / y }, width))
}

fn distance(count: u64, width: u32) -> Result<u32, CalcError> {
    if count >= width as u64 {
        Err(CalcError::Undefined)
    } else {
        Ok(count as u32)
    }
}

fn rank(symbol: &str) -> u8 {
    match symbol {
        "or" | "xor" => 0,
        "and" | "nand" | "nor" => 1,
        "+" | "-" => 2,
        _ => 3,
    }
}

fn operate(symbol: &str, a: u64, b: u64, w: u32) -> Calc {
    Ok(match symbol {
        "or" => a | b,
        "xor" => a ^ b,
        "and" => a & b,
        "nand" => (a & b) ^ mask(w),
        "nor" => (a | b) ^ mask(w),
        "+" => wrap(a as i128 + b as i128, w),
        "-" => wrap(a as i128 - b as i128, w),
        "*" => a.wrapping_mul(b) & mask(w),
        "/" => divide(a, b, w, false)?,
        "mod" => divide(a, b, w, true)?,
        "lsh" => (a << distance(b, w)?) & mask(w),
        // Arithmetic: the sign bit fills from the left.
        "rsh" => (to_signed(a, w) >> distance(b, w)?) as u64 & mask(w),
        _ => a >> distance(b, w)?,
    })
}

#[derive(Clone, Default)]
struct Level {
    operands: Vec<u64>,
    operators: Vec<&'static str>,
    tokens: Vec<Token>,
}

impl Level {
    fn reduce(&mut self, width: u32) -> Result<(&'static str, u64), CalcError> {
        let symbol = self.operators.pop().expect("operator");
        let b = self.operands.pop().expect("right");
        let a = self.operands.pop().expect("left");
        self.operands.push(operate(symbol, a, b, width)?);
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
    value: u64,
    term: Token,
}

#[derive(Clone)]
struct State {
    levels: Vec<Level>,
    phase: Phase,
    value: u64,
    /// "-" was pressed on an empty entry.
    negative: bool,
    term: Option<Token>,
    ready: bool,
    closed: bool,
    before: Option<Before>,
    done: bool,
    finished: Vec<Token>,
    repeat: Option<(&'static str, u64)>,
    error: Option<CalcError>,
}

impl State {
    fn new() -> State {
        State {
            levels: vec![Level::default()],
            phase: Phase::Result,
            value: 0,
            negative: false,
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

fn int(bits: u64) -> Token {
    Token::Num(Value::Bits(bits))
}

fn resize_token(token: &Token, old: u32, new: u32) -> Token {
    let resize = |bits: u64| wrap(to_signed(bits, old) as i128, new);
    match token {
        Token::Num(Value::Bits(bits)) => int(resize(*bits)),
        Token::Group(tokens) => Token::Group(tokens.iter().map(|t| resize_token(t, old, new)).collect()),
        Token::Fn { name, arg, unit } => Token::Fn { name: name.clone(), arg: Box::new(resize_token(arg, old, new)), unit: *unit },
        other => other.clone(),
    }
}

pub struct Programmer {
    state: State,
    pub base: u32,
    pub word: Word,
    pub shift_mode: ShiftMode,
    carry: u64,
    memory: Vec<u64>,
}

impl Default for Programmer {
    fn default() -> Programmer {
        Programmer { state: State::new(), base: 10, word: Word::Qword, shift_mode: ShiftMode::Arithmetic, carry: 0, memory: Vec::new() }
    }
}

impl Programmer {
    pub fn width(&self) -> u32 {
        self.word.width()
    }
    fn current(&self) -> u64 {
        match self.state.phase {
            Phase::Pending => self.state.levels.last().and_then(|l| l.operands.last()).copied().unwrap_or(0),
            _ => self.state.value,
        }
    }
    fn term(&self) -> Token {
        self.state.term.clone().unwrap_or_else(|| int(self.current()))
    }
    fn clear(&mut self) {
        self.state = State::new();
        self.carry = 0;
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
        let value = self.state.value;
        let repeat = self.state.repeat;
        self.state = State::new();
        self.state.value = value;
        self.state.repeat = repeat;
        self.state.ready = true;
    }
    fn show(&mut self, value: u64, source: Option<Token>) {
        let s = &mut self.state;
        s.phase = Phase::Result;
        s.value = value;
        s.term = source;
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
            if let Some(before) = self.state.before.clone() {
                self.state.levels = before.levels;
                self.state.phase = Phase::Result;
                self.state.value = before.value;
                self.state.term = Some(before.term);
            }
        }
        let operand = self.current();
        let source = self.term();
        let before = Before { levels: self.state.levels.clone(), value: operand, term: source.clone() };
        let tokens = self.expression_tokens();
        let width = self.width();
        let level = self.state.levels.last_mut().expect("level");
        level.tokens.push(source);
        level.operands.push(operand);
        while level.operators.last().is_some_and(|top| rank(top) >= rank(symbol)) {
            if let Err(error) = level.reduce(width) {
                self.fail(error, tokens);
                return;
            }
        }
        level.operators.push(symbol);
        level.tokens.push(Token::Op(symbol));
        let s = &mut self.state;
        s.phase = Phase::Pending;
        s.term = None;
        s.ready = false;
        s.closed = false;
        s.before = Some(before);
    }

    fn begin_number(&mut self) {
        if self.state.error.is_some() {
            self.clear();
        }
        self.reopen();
        if self.state.closed {
            self.operator("*");
        }
    }

    fn limit(&self, negative: bool) -> u64 {
        if self.base != 10 {
            return mask(self.width());
        }
        (1u64 << (self.width() - 1)) - u64::from(!negative)
    }

    fn digit(&mut self, figure: char) {
        let Some(value) = figure.to_digit(16) else { return };
        if value >= self.base {
            return;
        }
        if self.state.phase != Phase::Typing || self.state.done {
            self.begin_number();
            let s = &mut self.state;
            s.phase = Phase::Typing;
            s.value = 0;
            s.term = None;
            s.negative = false;
            s.ready = true;
        }
        let signed = to_signed(self.state.value, self.width());
        let negative = self.base == 10 && signed < 0;
        let magnitude: u64 = if self.base == 10 { signed.unsigned_abs() } else { self.state.value };
        let next = magnitude as u128 * self.base as u128 + value as u128;
        let below = negative || self.state.negative;
        if next > self.limit(below) as u128 {
            return;
        }
        self.state.value = wrap(if below { -(next as i128) } else { next as i128 }, self.width());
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
        if self.state.error.is_some() || self.state.levels.len() > 100 {
            return;
        }
        let s = &mut self.state;
        s.levels.push(Level::default());
        s.phase = Phase::Result;
        s.value = 0;
        s.term = None;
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
        let width = self.width();
        let level = self.state.levels.last_mut().expect("level");
        level.tokens.push(source);
        level.operands.push(operand);
        while !level.operators.is_empty() {
            if let Err(error) = level.reduce(width) {
                self.fail(error, tokens);
                return;
            }
        }
        let level = self.state.levels.pop().expect("level");
        let value = level.operands[0];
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

    fn finish(&mut self, tokens: Vec<Token>, value: u64) {
        self.show(value, None);
        self.state.levels = vec![Level::default()];
        self.state.done = true;
        self.state.finished = tokens;
    }

    fn repeat_on(&mut self, start: Token, left: u64, symbol: &'static str, operand: u64) {
        let tokens = self.expression_tokens();
        match operate(symbol, left, operand, self.width()) {
            Ok(value) => self.finish(vec![start, Token::Op(symbol), int(operand), Token::Equals], value),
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
            if let Some((symbol, operand)) = self.state.repeat {
                self.repeat_on(int(left), left, symbol, operand);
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
        if self.state.levels.last().is_some_and(|l| l.operators.is_empty()) {
            if let Some((symbol, right)) = self.state.repeat {
                self.repeat_on(source, operand, symbol, right);
                return;
            }
        }
        let tokens = self.expression_tokens();
        let width = self.width();
        let level = self.state.levels.last_mut().expect("level");
        level.tokens.push(source);
        level.operands.push(operand);
        let mut last = None;
        while !level.operators.is_empty() {
            match level.reduce(width) {
                Ok(step) => last = Some(step),
                Err(error) => {
                    self.fail(error, tokens);
                    return;
                }
            }
        }
        let mut expression = level.tokens.clone();
        expression.push(Token::Equals);
        let value = level.operands[0];
        self.state.repeat = last;
        self.finish(expression, value);
    }

    fn apply(&mut self, name: &str, value_of: impl FnOnce(&mut Programmer, u64) -> u64) {
        if self.state.error.is_some() {
            return;
        }
        let operand = self.current();
        let inner = if self.state.done { int(operand) } else { self.term() };
        let source = Token::Fn { name: name.into(), arg: Box::new(inner), unit: None };
        self.reopen();
        let value = value_of(self, operand);
        self.show(value, Some(source));
    }

    fn rotate(&mut self, left: bool) {
        let through = self.shift_mode == ShiftMode::Carry;
        let name = format!("{}{}", if left { "rol" } else { "ror" }, if through { "c" } else { "" });
        self.apply(&name, |machine, bits| {
            let w = machine.width();
            let out = if left { bits >> (w - 1) } else { bits & 1 };
            let into = if through { machine.carry } else { out };
            if through {
                machine.carry = out;
            }
            if left {
                ((bits << 1) | into) & mask(w)
            } else {
                (bits >> 1) | (into << (w - 1))
            }
        });
    }

    fn shift(&mut self, left: bool) {
        match self.shift_mode {
            ShiftMode::Rotate | ShiftMode::Carry => self.rotate(left),
            mode => self.operator(if left {
                "lsh"
            } else if mode == ShiftMode::Logical {
                "rshl"
            } else {
                "rsh"
            }),
        }
    }

    fn toggle_sign(&mut self) {
        if self.state.error.is_some() || self.current() == 0 {
            if self.state.error.is_none() && self.state.phase == Phase::Typing {
                self.state.negative = !self.state.negative;
            }
            return;
        }
        if self.state.phase == Phase::Typing && !self.state.done && self.base == 10 {
            self.state.value = self.state.value.wrapping_neg() & mask(self.width());
            return;
        }
        self.apply("negate", |machine, bits| bits.wrapping_neg() & mask(machine.width()));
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
        if self.base == 10 {
            self.state.value = wrap((to_signed(self.state.value, self.width()) / 10) as i128, self.width());
        } else {
            self.state.value /= self.base as u64;
        }
    }

    fn clear_entry(&mut self) {
        if self.state.error.is_some() || self.state.done {
            self.clear();
            return;
        }
        let s = &mut self.state;
        s.phase = Phase::Typing;
        s.value = 0;
        s.negative = false;
        s.term = None;
        s.ready = true;
        s.closed = false;
    }

    fn take(&mut self, value: u64) {
        self.begin_number();
        let width = self.width();
        self.show(value & mask(width), None);
    }

    pub fn set_base(&mut self, base: u32) {
        if self.state.phase == Phase::Typing {
            let value = self.state.value;
            self.show(value, None);
        }
        self.base = base;
    }

    /// Changes the word size; numbers keep their sign.
    pub fn set_word(&mut self, word: Word) {
        if word == self.word {
            return;
        }
        if self.state.error.is_some() {
            self.clear();
        }
        let old = self.width();
        let new = word.width();
        let resize = |bits: u64| wrap(to_signed(bits, old) as i128, new);
        let tokens = |list: &[Token]| list.iter().map(|t| resize_token(t, old, new)).collect::<Vec<_>>();
        self.word = word;
        let s = &mut self.state;
        s.value = resize(s.value);
        if s.phase == Phase::Typing {
            s.phase = Phase::Result;
        }
        for level in &mut s.levels {
            level.operands = level.operands.iter().map(|&x| resize(x)).collect();
            level.tokens = tokens(&level.tokens);
        }
        s.term = s.term.as_ref().map(|t| resize_token(t, old, new));
        s.finished = tokens(&s.finished);
        s.repeat = s.repeat.map(|(symbol, operand)| (symbol, resize(operand)));
        // A waiting operator can still be replaced after the change.
        if let Some(before) = &mut s.before {
            for level in &mut before.levels {
                level.operands = level.operands.iter().map(|&x| resize(x)).collect();
                level.tokens = tokens(&level.tokens);
            }
            before.value = resize(before.value);
            before.term = resize_token(&before.term, old, new);
        }
        self.memory = self.memory.iter().map(|&x| resize(x)).collect();
    }

    pub fn toggle_bit(&mut self, index: u32) {
        if self.state.error.is_some() || index >= self.width() {
            return;
        }
        let operand = self.current();
        self.reopen();
        self.show(operand ^ (1u64 << index), None);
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
        let width = self.width();
        let work = |a: u64| wrap(if subtract { a as i128 - operand as i128 } else { a as i128 + operand as i128 }, width);
        if self.memory.is_empty() {
            self.memory.push(work(0));
            return;
        }
        if let Some(item) = self.memory.get_mut(index) {
            *item = work(*item);
        }
    }
}

impl Machine for Programmer {
    fn press(&mut self, key: &str) {
        if let Some(figure) = key.strip_prefix("digit:") {
            if let Some(figure) = figure.chars().next() {
                self.digit(figure);
            }
            return;
        }
        match key {
            "plus" => self.operator("+"),
            "minus" => self.operator("-"),
            "multiply" => self.operator("*"),
            "divide" => self.operator("/"),
            "mod" => self.operator("mod"),
            "and" => self.operator("and"),
            "or" => self.operator("or"),
            "xor" => self.operator("xor"),
            "nand" => self.operator("nand"),
            "nor" => self.operator("nor"),
            "not" => self.apply("NOT", |machine, bits| bits ^ mask(machine.width())),
            "shiftLeft" => self.shift(true),
            "shiftRight" => self.shift(false),
            "openParenthesis" => self.open_parenthesis(),
            "closeParenthesis" => self.close_parenthesis(),
            "equals" => self.equals(),
            "negate" => self.toggle_sign(),
            "backspace" => self.backspace(),
            "clearEntry" => self.clear_entry(),
            "clear" => self.clear(),
            "nextWord" => self.set_word(self.word.next()),
            "wordQword" => self.set_word(Word::Qword),
            "wordDword" => self.set_word(Word::Dword),
            "wordWord" => self.set_word(Word::Word),
            "wordByte" => self.set_word(Word::Byte),
            "baseHex" => self.set_base(16),
            "baseDec" => self.set_base(10),
            "baseOct" => self.set_base(8),
            "baseBin" => self.set_base(2),
            "shiftArithmetic" => self.shift_mode = ShiftMode::Arithmetic,
            "shiftLogical" => self.shift_mode = ShiftMode::Logical,
            "shiftRotate" => self.shift_mode = ShiftMode::Rotate,
            "shiftCarry" => self.shift_mode = ShiftMode::Carry,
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
            _ => {}
        }
    }
    fn view(&self) -> View {
        let error = self.state.error;
        View {
            error,
            entry: None,
            value: error.is_none().then(|| Value::Bits(self.current())),
            expression: self.expression_tokens(),
            parentheses: self.state.levels.len() - 1,
            style: Style { base: self.base, width: self.width(), ..Style::default() },
        }
    }
    fn memory(&self) -> Vec<Value> {
        self.memory.iter().map(|&x| Value::Bits(x)).collect()
    }
    fn history(&self) -> &[HistoryItem] {
        &[]
    }
    fn memory_add_at(&mut self, index: usize, subtract: bool) {
        self.change_memory(index, subtract);
    }
    fn memory_recall_at(&mut self, index: usize) {
        if let Some(&value) = self.memory.get(index) {
            self.take(value);
        }
    }
    fn memory_remove(&mut self, index: usize) {
        if index < self.memory.len() {
            self.memory.remove(index);
        }
    }
    fn history_recall(&mut self, _index: usize) {}
    fn paste(&mut self, text: &str) -> bool {
        let cleaned: String = text.chars().filter(|c| !c.is_whitespace() && *c != '_' && *c != '\'').collect();
        if cleaned.is_empty() || cleaned.len() > 80 {
            return false;
        }
        let width = self.width();
        let value = if self.base == 10 {
            let body = cleaned.strip_prefix('-').unwrap_or(&cleaned);
            if body.is_empty() || !body.bytes().all(|b| b.is_ascii_digit()) {
                return false;
            }
            let Ok(number) = cleaned.parse::<i128>() else { return false };
            if number < -(1i128 << (width - 1)) || number > self.limit(false) as i128 {
                return false;
            }
            wrap(number, width)
        } else {
            let body = if self.base == 16 {
                cleaned.strip_prefix("0x").or_else(|| cleaned.strip_prefix("0X")).unwrap_or(&cleaned)
            } else {
                &cleaned
            };
            if body.is_empty() || !body.chars().all(|c| c.is_digit(self.base)) {
                return false;
            }
            match u128::from_str_radix(body, self.base) {
                Ok(number) if number <= mask(width) as u128 => number as u64,
                _ => return false,
            }
        };
        self.take(value);
        true
    }
}
