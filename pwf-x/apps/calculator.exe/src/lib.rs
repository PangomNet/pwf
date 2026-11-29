//! The calculation core of the PWF Calculator: no window, no platform code.
//! It is a port of the web version, and `tests/parity.rs` holds both to the
//! same results.

pub mod bigint;
pub mod converter;
pub mod dates;
pub mod format;
pub mod functions;
pub mod graph;
pub mod machine;
pub mod programmer;
pub mod rational;
pub mod scientific;
pub mod standard;
pub mod strings_data;
pub mod theme_data;
pub mod units_data;
