//! Holds the native core to the results of the web version. The cases are
//! written by `tools/generate.mjs`; regenerate them when the web version
//! changes.

use calc::converter::{Converter, Side};
use calc::dates::{self, Day};
use calc::format::{format_entry, format_expression, format_value, read_expression, read_number, ENGLISH, GERMAN};
use calc::graph;
use calc::machine::Machine;
use calc::programmer::Programmer;
use calc::scientific::Scientific;
use calc::standard::Standard;

/// Keys the window still passes on while an error shows (`KEYS_ON_ERROR`).
const ON_ERROR: [&str; 4] = ["clear", "clearEntry", "backspace", "equals"];

fn state(machine: &dyn Machine) -> String {
    let view = machine.view();
    let number = |value: &calc::machine::Value| format_value(value, ENGLISH, view.style);
    let display = match (view.error, &view.entry) {
        (Some(error), _) => error.code().to_string(),
        (None, Some(entry)) => format_entry(entry, ENGLISH),
        (None, None) => number(view.value.as_ref().expect("value")),
    };
    let memory = machine.memory().iter().map(number).collect::<Vec<_>>().join(";");
    let history = machine.history();
    let first = history.first().map(|h| format!("{} {}", format_expression(&h.expression, ENGLISH, view.style), number(&h.result))).unwrap_or_default();
    [display, format_expression(&view.expression, ENGLISH, view.style), memory, history.len().to_string(), first, view.parentheses.to_string()].join("|")
}

fn hash(mut value: u64, text: &str) -> u64 {
    for byte in text.bytes().chain(std::iter::once(b'\n')) {
        value = (value ^ byte as u64).wrapping_mul(0x100_0000_01b3);
    }
    value
}

fn create(mode: &str) -> Box<dyn Machine> {
    match mode {
        "standard" => Box::new(Standard::default()),
        "scientific" => Box::new(Scientific::with_random(Box::new(|| "25".to_string()))),
        _ => Box::new(Programmer::default()),
    }
}

fn press(machine: &mut dyn Machine, key: &str) {
    if machine.view().error.is_some() && !key.starts_with("digit:") && !ON_ERROR.contains(&key) {
        return;
    }
    machine.press(key);
}

#[test]
fn every_key_sequence_matches_the_web_version() {
    let cases = include_str!("parity.tsv");
    let mut failures = Vec::new();
    let mut count = 0;
    for line in cases.lines() {
        let mut parts = line.splitn(4, '\t');
        let (mode, keys, digest, expected) = (parts.next().unwrap(), parts.next().unwrap(), parts.next().unwrap(), parts.next().unwrap());
        count += 1;
        let mut machine = create(mode);
        let mut value = 0xcbf2_9ce4_8422_2325u64;
        for key in keys.split(' ') {
            press(machine.as_mut(), key);
            value = hash(value, &state(machine.as_ref()));
        }
        if format!("{value:x}") != digest {
            let actual = state(machine.as_ref());
            failures.push(format!("{mode}: {keys}\n  web  {expected}\n  rust {actual}"));
        }
    }
    assert!(failures.is_empty(), "{} of {count} sequences differ:\n{}", failures.len(), failures.iter().take(8).cloned().collect::<Vec<_>>().join("\n"));
}

#[test]
fn conversions_match_the_web_version() {
    let mut failures = Vec::new();
    for line in include_str!("parity-convert.tsv").lines() {
        let parts: Vec<&str> = line.split('\t').collect();
        let [category, from, to, input, output, extras] = parts[..] else { panic!("line {line}") };
        let mut converter = Converter::new(false);
        converter.set_category(category);
        converter.set_unit(Side::From, from);
        converter.set_unit(Side::To, to);
        for c in input.trim_start_matches('-').chars() {
            converter.press(&if c == '.' { "decimal".to_string() } else { format!("digit:{c}") });
        }
        if input.starts_with('-') {
            converter.press("negate");
        }
        let view = converter.view();
        let list = view.extras.iter().map(|e| format!("{}={}", e.unit.id, e.text)).collect::<Vec<_>>().join(";");
        if view.to.1 != output || list != extras {
            failures.push(format!("{category} {from}->{to} {input}: web {output} [{extras}] rust {} [{list}]", view.to.1));
        }
    }
    assert!(failures.is_empty(), "{} conversions differ:\n{}", failures.len(), failures.iter().take(8).cloned().collect::<Vec<_>>().join("\n"));
}

#[test]
fn dates_and_pasted_numbers_match_the_web_version() {
    let mut failures = Vec::new();
    for line in include_str!("parity-other.tsv").lines() {
        let parts: Vec<&str> = line.split('\t').collect();
        let [kind, a, b, expected] = parts[..] else { panic!("line {line}") };
        let actual = match kind {
            "difference" => match (Day::parse(a), Day::parse(b)) {
                (Some(x), Some(y)) => {
                    let d = dates::difference(x, y);
                    format!("{} {} {} {} {}", d.years, d.months, d.weeks, d.days, d.total)
                }
                _ => "-".into(),
            },
            "shift" => {
                let numbers: Vec<i64> = b.split(' ').map(|n| n.parse().unwrap()).collect();
                Day::parse(a)
                    .and_then(|day| dates::shift(day, numbers[0], numbers[1], numbers[2], numbers[3] == 1))
                    .map_or("-".into(), Day::iso)
            }
            "expression" => read_expression(b, if a == "de" { GERMAN } else { ENGLISH }, a.ends_with('+'))
                .map_or("-".into(), |steps| steps.iter().map(|s| s.label()).collect::<Vec<_>>().join(" ")),
            _ => read_number(b, if a == "de" { GERMAN } else { ENGLISH }).unwrap_or_else(|| "-".into()),
        };
        if actual != expected {
            failures.push(format!("{kind} {a} {b}: web {expected} rust {actual}"));
        }
    }
    assert!(failures.is_empty(), "{} cases differ:\n{}", failures.len(), failures.iter().take(8).cloned().collect::<Vec<_>>().join("\n"));
}

#[test]
fn equations_match_the_web_version() {
    let mut failures = Vec::new();
    for line in include_str!("parity-graph.tsv").lines() {
        let parts: Vec<&str> = line.split('\t').collect();
        let [source, axis, detail, results] = parts[..] else { panic!("line {line}") };
        match graph::compile(source) {
            Err(error) => {
                if axis != "error" || error.code != detail {
                    failures.push(format!("{source:?}: web {axis} {detail}, rust error {}", error.code));
                }
            }
            Ok(equation) => {
                if axis == "error" {
                    failures.push(format!("{source:?}: web refuses it ({detail}), rust accepts"));
                    continue;
                }
                let names: String = equation.parameters.iter().collect();
                let values = equation.parameters.iter().enumerate().map(|(i, &c)| (c, i as f64 + 1.5)).collect();
                if names != detail {
                    failures.push(format!("{source:?}: parameters web {detail} rust {names}"));
                }
                for (x, expected) in [-7.5, -2.0, -1.0, -0.25, 0.0, 0.25, 1.0, 2.0, 3.5, 10.0].iter().zip(results.split(' ')) {
                    let actual = equation.evaluate(*x, &values);
                    let same = match expected.parse::<f64>() {
                        Ok(e) if expected != "nan" => (actual - e).abs() <= 1e-12 * e.abs().max(1.0),
                        _ => !actual.is_finite(),
                    };
                    if !same {
                        failures.push(format!("{source:?} at {x}: web {expected} rust {actual}"));
                    }
                }
            }
        }
    }
    assert!(failures.is_empty(), "{} differences:\n{}", failures.len(), failures.iter().take(10).cloned().collect::<Vec<_>>().join("\n"));
}
