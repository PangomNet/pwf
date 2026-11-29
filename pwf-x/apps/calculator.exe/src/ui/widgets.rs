//! Keys and grids, the building blocks of every keypad.

use super::platform::{BOLD, REGULAR};
use super::skin::{key_surface, Kind, Skin, Touch};
use eframe::egui::{self, Align2, Color32, FontFamily, FontId, Painter, Pos2, Rect, Sense, Ui, Vec2, WidgetInfo, WidgetType};

pub fn regular(size: f32) -> FontId {
    FontId::new(size, FontFamily::Name(REGULAR.into()))
}
pub fn bold(size: f32) -> FontId {
    FontId::new(size, FontFamily::Name(BOLD.into()))
}

/// The cells of a grid, row by row.
pub fn grid(rect: Rect, columns: usize, rows: usize, gap: f32) -> Vec<Rect> {
    let width = (rect.width() - gap * (columns as f32 - 1.0)) / columns as f32;
    let height = (rect.height() - gap * (rows as f32 - 1.0)) / rows as f32;
    (0..rows)
        .flat_map(|row| {
            (0..columns).map(move |column| {
                let corner = Pos2::new(rect.left() + column as f32 * (width + gap), rect.top() + row as f32 * (height + gap));
                Rect::from_min_size(corner, Vec2::new(width, height))
            })
        })
        .collect()
}

/// Text that shrinks until it fits the width; returns the used size.
pub fn fitted(painter: &Painter, anchor: Pos2, align: Align2, text: &str, font: FontId, color: Color32, width: f32) -> f32 {
    let mut size = font.size;
    let measure = |size: f32| painter.layout_no_wrap(text.to_string(), FontId::new(size, font.family.clone()), color).size().x;
    let natural = measure(size);
    if natural > width && natural > 0.0 {
        size = (size * width / natural * 0.98).max(7.0);
    }
    painter.text(anchor, align, text, FontId::new(size, font.family.clone()), color);
    size
}

pub struct Button<'a> {
    pub id: &'a str,
    pub label: &'a str,
    /// What a screen reader or the tooltip says.
    pub name: &'a str,
    pub kind: Kind,
    pub size: f32,
    pub selected: bool,
    pub disabled: bool,
    /// Shows the pressed look, such as after a key of the keyboard.
    pub flash: bool,
}

impl<'a> Button<'a> {
    pub fn new(id: &'a str, label: &'a str, kind: Kind) -> Button<'a> {
        Button { id, label, name: label, kind, size: 18.0, selected: false, disabled: false, flash: false }
    }
}

/// Draws a button into `rect` and reports a click.
pub fn button(ui: &mut Ui, skin: &Skin, rect: Rect, spec: Button) -> bool {
    let response = ui.interact(rect, egui::Id::new(("pwf-button", spec.id)), if spec.disabled { Sense::hover() } else { Sense::click() });
    let touch = Touch {
        hovered: response.hovered(),
        down: response.is_pointer_button_down_on() || spec.flash,
        selected: spec.selected,
        disabled: spec.disabled,
        focused: response.has_focus(),
    };
    let ink = key_surface(ui.painter(), rect, skin, spec.kind, touch);
    let font = if spec.kind == Kind::Digit || spec.kind == Kind::Quiet { bold(spec.size) } else { regular(spec.size) };
    // Pressed edges move their label by a pixel.
    let nudge = if touch.down && !spec.disabled { Vec2::new(1.0, 1.0) } else { Vec2::ZERO };
    fitted(ui.painter(), rect.center() + nudge, Align2::CENTER_CENTER, spec.label, font, ink, rect.width() - 4.0);
    let (name, disabled) = (spec.name.to_string(), spec.disabled);
    response.widget_info(|| WidgetInfo::labeled(WidgetType::Button, !disabled, &name));
    let clicked = response.clicked();
    if spec.name != spec.label {
        response.on_hover_text(spec.name);
    }
    clicked && !spec.disabled
}
