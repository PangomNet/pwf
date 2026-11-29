//! The standard mode, a port of `engine.js`. Operations run in the order they
//! are typed: 2 + 3 × 4 is 20.

use crate::machine::*;
use crate::rational::{Calc, CalcError, Rational};

pub const MAX_DIGITS: usize = 16;

#[derive(Clone, Copy, PartialEq)]
enum Phase {
    Typing,
    Result,
    Pending,
}

#[derive(Clone)]
struct State {
    phase: Phase,
    entry: String,
    value: Rational,
    term: Option<Token>,
    chain: Vec<Token>,
    accumulator: Option<Rational>,
    operator: Option<&'static str>,
    done: bool,
    repeat: Option<(&'static str, Rational)>,
    error: Option<CalcError>,
}

impl State {
    fn new() -> State {
        State {
            phase: Phase::Result,
            entry: "0".into(),
            value: Rational::zero(),
            term: None,
            chain: Vec::new(),
            accumulator: None,
            operator: None,
            done: false,
            repeat: None,
            error: None,
        }
    }
}

fn operate(symbol: &str, a: &Rational, b: &Rational) -> Calc {
    match symbol {
        "+" => a.add(b),
        "-" => a.sub(b),
        "*" => a.mul(b),
        _ => a.div(b),
    }
}

fn apply(name: &str, value: &Rational) -> Calc {
    match name {
        "reciprocal" => Rational::one().div(value),
        "square" => value.mul(value),
        "sqrt" => value.sqrt(),
        _ => Ok(value.neg()),
    }
}

fn number(value: Rational) -> Token {
    Token::Num(Value::Number(value))
}

pub struct Standard {
    state: State,
    memory: Vec<Rational>,
    history: Vec<HistoryItem>,
}

impl Default for Standard {
    fn default() -> Standard {
        Standard { state: State::new(), memory: Vec::new(), history: Vec::new() }
    }
}

impl Standard {
    fn current(&self) -> Rational {
        match self.state.phase {
            Phase::Typing => parse_entry(&self.state.entry, None).unwrap_or_else(|_| Rational::zero()),
            Phase::Pending => self.state.accumulator.clone().unwrap_or_else(Rational::zero),
            Phase::Result => self.state.value.clone(),
        }
    }
    fn term(&self) -> Token {
        self.state.term.clone().unwrap_or_else(|| number(self.current()))
    }
    fn clear(&mut self) {
        self.state = State::new();
    }
    fn reopen(&mut self) {
        if !self.state.done {
            return;
        }
        self.state.done = false;
        self.state.chain.clear();
        self.state.accumulator = None;
        self.state.operator = None;
    }
    fn show(&mut self, value: Rational, source: Option<Token>) {
        self.state.phase = Phase::Result;
        self.state.value = value;
        self.state.term = source;
    }
    fn fail(&mut self, error: CalcError, expression: Vec<Token>) {
        self.state = State::new();
        self.state.error = Some(error);
        self.state.chain = expression;
    }

    fn start_entry(&mut self) {
        if self.state.error.is_some() {
            self.clear();
        }
        if self.state.done {
            let repeat = self.state.repeat.clone();
            self.reopen();
            self.state.repeat = repeat;
        }
        if self.state.phase != Phase::Typing {
            self.state.phase = Phase::Typing;
            self.state.entry = "0".into();
            self.state.term = None;
        }
    }

    fn digit(&mut self, figure: char) {
        if !figure.is_ascii_digit() {
            return;
        }
        self.start_entry();
        if self.state.entry == "0" {
            self.state.entry = figure.to_string();
        } else if self.state.entry == "-0" {
            self.state.entry = format!("-{figure}");
        } else if count_digits(&self.state.entry) < MAX_DIGITS {
            self.state.entry.push(figure);
        }
    }

    fn decimal(&mut self) {
        self.start_entry();
        if !self.state.entry.contains('.') {
            self.state.entry.push('.');
        }
    }

    fn operator(&mut self, symbol: &'static str) {
        if self.state.error.is_some() {
            return;
        }
        self.reopen();
        self.state.repeat = None;
        if self.state.phase == Phase::Pending {
            self.state.chain.pop();
            self.state.chain.push(Token::Op(symbol));
            self.state.operator = Some(symbol);
            return;
        }
        let operand = self.current();
        let mut written = self.state.chain.clone();
        written.push(self.term());
        let total = match (self.state.operator, &self.state.accumulator) {
            (Some(previous), Some(accumulator)) => operate(previous, accumulator, &operand),
            _ => Ok(operand),
        };
        let mut chain = written.clone();
        chain.push(Token::Op(symbol));
        match total {
            Ok(total) => {
                if self.state.operator.is_some() {
                    // Without precedence, as in the Windows calculator, the operator
                    // completes the calculation before it, and a new one starts with the result.
                    written.push(Token::Equals);
                    self.record(written, total.clone());
                    chain = vec![number(total.clone()), Token::Op(symbol)];
                }
                self.state.accumulator = Some(total.clone());
                self.state.operator = Some(symbol);
                self.state.chain = chain;
                self.state.value = total;
                self.state.term = None;
                self.state.phase = Phase::Pending;
            }
            Err(error) => self.fail(error, chain),
        }
    }

    fn record(&mut self, expression: Vec<Token>, result: Rational) {
        self.history.insert(0, HistoryItem { expression, result: Value::Number(result) });
        self.history.truncate(HISTORY_LIMIT);
    }

    fn finish(&mut self, expression: Vec<Token>, result: Calc) {
        match result {
            Ok(result) => {
                self.record(expression.clone(), result.clone());
                self.state.chain = expression;
                self.state.done = true;
                self.state.accumulator = None;
                self.state.operator = None;
                self.show(result, None);
            }
            Err(error) => self.fail(error, expression),
        }
    }

    fn equals(&mut self) {
        if self.state.error.is_some() {
            self.clear();
            return;
        }
        if let (Some(symbol), false) = (self.state.operator, self.state.done) {
            let accumulator = self.state.accumulator.clone().unwrap_or_else(Rational::zero);
            let operand = self.current();
            self.state.repeat = Some((symbol, operand.clone()));
            let mut expression = self.state.chain.clone();
            expression.push(self.term());
            expression.push(Token::Equals);
            let result = operate(symbol, &accumulator, &operand);
            self.finish(expression, result);
            return;
        }
        let left = self.current();
        let start = if self.state.done { number(left.clone()) } else { self.term() };
        match self.state.repeat.clone() {
            Some((symbol, operand)) => {
                let result = operate(symbol, &left, &operand);
                self.finish(vec![start, Token::Op(symbol), number(operand), Token::Equals], result);
            }
            None => self.finish(vec![start, Token::Equals], Ok(left)),
        }
    }

    /// a + b % adds b percent of a; for × and ÷ it stands for b / 100.
    fn percent(&mut self) {
        if self.state.error.is_some() {
            return;
        }
        self.reopen();
        let Some(symbol) = self.state.operator else {
            self.show(Rational::zero(), Some(number(Rational::zero())));
            return;
        };
        let operand = self.current();
        let mut expression = self.state.chain.clone();
        expression.push(self.term());
        let accumulator = self.state.accumulator.clone().unwrap_or_else(Rational::zero);
        let result = if symbol == "+" || symbol == "-" { accumulator.mul(&operand) } else { Ok(operand) }
            .and_then(|base| base.div(&Rational::integer(100)));
        match result {
            Ok(value) => self.show(value.clone(), Some(number(value))),
            Err(error) => self.fail(error, expression),
        }
    }

    fn unary(&mut self, name: &'static str) {
        if self.state.error.is_some() {
            return;
        }
        let operand = self.current();
        let inner = if self.state.done { number(operand.clone()) } else { self.term() };
        let source = Token::Fn { name: name.into(), arg: Box::new(inner), unit: None };
        self.reopen();
        let mut expression = self.state.chain.clone();
        expression.push(source.clone());
        match apply(name, &operand) {
            Ok(value) => self.show(value, Some(source)),
            Err(error) => self.fail(error, expression),
        }
    }

    fn toggle_sign(&mut self) {
        if self.state.error.is_some() {
            return;
        }
        if self.state.phase == Phase::Typing {
            if self.state.entry == "0" {
                return;
            }
            self.state.entry = match self.state.entry.strip_prefix('-') {
                Some(rest) => rest.to_string(),
                None => format!("-{}", self.state.entry),
            };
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
        self.state.phase = Phase::Typing;
        self.state.entry = "0".into();
        self.state.term = None;
    }

    fn take(&mut self, value: Rational) {
        if self.state.error.is_some() {
            self.clear();
        }
        self.reopen();
        self.show(value, None);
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
        match work(&self.memory[index]) {
            Ok(value) => self.memory[index] = value,
            Err(error) => self.fail(error, Vec::new()),
        }
    }
}

impl Machine for Standard {
    fn press(&mut self, key: &str) {
        if let Some(figure) = key.strip_prefix("digit:") {
            if let Some(figure) = figure.chars().next() {
                self.digit(figure);
            }
            return;
        }
        match key {
            "decimal" => self.decimal(),
            "plus" => self.operator("+"),
            "minus" => self.operator("-"),
            "multiply" => self.operator("*"),
            "divide" => self.operator("/"),
            "equals" => self.equals(),
            "percent" => self.percent(),
            "reciprocal" => self.unary("reciprocal"),
            "square" => self.unary("square"),
            "sqrt" => self.unary("sqrt"),
            "negate" => self.toggle_sign(),
            "backspace" => self.backspace(),
            "clearEntry" => self.clear_entry(),
            "clear" => self.clear(),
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
            _ => {}
        }
    }
    fn view(&self) -> View {
        let mut expression = self.state.chain.clone();
        if !self.state.done && self.state.error.is_none() && self.state.phase == Phase::Result {
            expression.extend(self.state.term.clone());
        }
        let error = self.state.error;
        View {
            error,
            entry: (error.is_none() && self.state.phase == Phase::Typing).then(|| self.state.entry.clone()),
            value: error.is_none().then(|| Value::Number(self.current())),
            expression,
            parentheses: 0,
            style: Style::default(),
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
        self.state.chain = expression;
        self.state.done = true;
    }
    fn paste(&mut self, text: &str) -> bool {
        let Ok(value) = Rational::parse(text) else { return false };
        if !is_plain_number(text, MAX_DIGITS) {
            self.take(value);
            return true;
        }
        self.start_entry();
        self.state.entry = text.to_string();
        true
    }
}
