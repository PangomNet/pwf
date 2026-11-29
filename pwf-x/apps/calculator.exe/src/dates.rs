//! Date calculation, a port of `dates.js`. Dates are Gregorian days without a
//! time zone, counted from 1970-01-01.

pub const MAX_OFFSET: i64 = 999;

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct Day(pub i64);

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Difference {
    pub years: i64,
    pub months: i64,
    pub weeks: i64,
    pub days: i64,
    pub total: i64,
}

fn leap(year: i64) -> bool {
    year % 4 == 0 && (year % 100 != 0 || year % 400 == 0)
}
pub fn days_in_month(year: i64, month: u32) -> u32 {
    match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        _ => 28 + u32::from(leap(year)),
    }
}

impl Day {
    pub fn from_ymd(year: i64, month: u32, day: u32) -> Day {
        let y = if month <= 2 { year - 1 } else { year };
        let era = y.div_euclid(400);
        let yoe = y - era * 400;
        let mp = (month as i64 + 9) % 12;
        let doy = (153 * mp + 2) / 5 + day as i64 - 1;
        let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
        Day(era * 146_097 + doe - 719_468)
    }
    pub fn ymd(self) -> (i64, u32, u32) {
        let z = self.0 + 719_468;
        let era = z.div_euclid(146_097);
        let doe = z - era * 146_097;
        let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
        let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
        let mp = (5 * doy + 2) / 153;
        let day = (doy - (153 * mp + 2) / 5 + 1) as u32;
        let month = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
        (yoe + era * 400 + i64::from(month <= 2), month, day)
    }
    /// 0 is Monday.
    pub fn weekday(self) -> u32 {
        (self.0 + 3).rem_euclid(7) as u32
    }
    pub fn first() -> Day {
        Day::from_ymd(1601, 1, 1)
    }
    pub fn last() -> Day {
        Day::from_ymd(9999, 12, 31)
    }
    pub fn in_range(self) -> bool {
        self >= Day::first() && self <= Day::last()
    }
    /// An ISO day such as "2026-02-28" within the supported range.
    pub fn parse(text: &str) -> Option<Day> {
        let bytes = text.as_bytes();
        if bytes.len() != 10 || bytes[4] != b'-' || bytes[7] != b'-' {
            return None;
        }
        let number = |range: std::ops::Range<usize>| {
            let part = &text[range];
            part.bytes().all(|b| b.is_ascii_digit()).then(|| part.parse::<i64>().ok()).flatten()
        };
        let (year, month, day) = (number(0..4)?, number(5..7)? as u32, number(8..10)? as u32);
        Day::checked(year, month, day)
    }
    pub fn checked(year: i64, month: u32, day: u32) -> Option<Day> {
        if !(1..=12).contains(&month) || day < 1 || day > days_in_month(year, month) {
            return None;
        }
        let result = Day::from_ymd(year, month, day);
        result.in_range().then_some(result)
    }
    pub fn iso(self) -> String {
        let (y, m, d) = self.ymd();
        format!("{y:04}-{m:02}-{d:02}")
    }
    /// The same day some months later; the 31st becomes the last day of a shorter month.
    pub fn add_months(self, count: i64) -> Day {
        let (year, month, day) = self.ymd();
        let total = year * 12 + month as i64 - 1 + count;
        let new_year = total.div_euclid(12);
        let new_month = total.rem_euclid(12) as u32 + 1;
        Day::from_ymd(new_year, new_month, day.min(days_in_month(new_year, new_month)))
    }
}

pub fn difference(first: Day, second: Day) -> Difference {
    let (start, end) = if first <= second { (first, second) } else { (second, first) };
    let total = end.0 - start.0;
    let (year, month, _) = start.ymd();
    let mut pivot = start;
    let mut found = [0i64; 3];
    let sizes = [365, days_in_month(year, month) as i64, 7];
    for (index, size) in sizes.iter().enumerate() {
        let step = |date: Day, count: i64| match index {
            0 => date.add_months(12 * count),
            1 => date.add_months(count),
            _ => Day(date.0 + 7 * count),
        };
        // The largest number of whole steps that does not pass the end.
        let mut count = (end.0 - pivot.0) / size;
        while count > 0 && step(pivot, count) > end {
            count -= 1;
        }
        while step(pivot, count + 1) <= end {
            count += 1;
        }
        found[index] = count;
        pivot = step(pivot, count);
    }
    Difference { years: found[0], months: found[1], weeks: found[2], days: end.0 - pivot.0, total }
}

/// Adding applies the large units first, subtracting the small ones.
pub fn shift(start: Day, years: i64, months: i64, days: i64, subtract: bool) -> Option<Day> {
    let sign = if subtract { -1 } else { 1 };
    let mut date = start;
    let mut steps = [0, 1, 2];
    if subtract {
        steps.reverse();
    }
    for step in steps {
        date = match step {
            0 => date.add_months(sign * 12 * years),
            1 => date.add_months(sign * months),
            _ => Day(date.0 + sign * days),
        };
    }
    date.in_range().then_some(date)
}
