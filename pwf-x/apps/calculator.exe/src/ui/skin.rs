//! The PWF design, drawn natively. Colors come from the core themes
//! (`theme_data.rs`). Shapes are translated by hand: some themes have their own
//! drawing ("full"), all others use the plain PWF shapes with their colors.

use calc::theme_data::{Look, ThemeData, THEMES};
use eframe::egui::{self, emath::GuiRounding, Color32, CornerRadius, Mesh, Painter, Pos2, Rect, Shape, Stroke, StrokeKind};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Form {
    /// Rounded PWF controls.
    Plain,
    /// Outset and inset edges, like Windows 95.
    Bevel,
    /// Beige buttons with a colored ring and a glossy title bar.
    Luna,
    /// Flat square tiles.
    Tiles,
}

/// Themes whose shapes are translated; the others show their colors on the
/// plain PWF shapes.
pub fn is_translated(id: &str) -> bool {
    matches!(id, "standard" | "quiet" | "high-contrast" | "chunky-90s" | "experience" | "metro")
}

#[derive(Clone, Copy)]
pub struct Skin {
    pub form: Form,
    pub dark: bool,
    pub radius: f32,
    pub accent: Color32,
    pub on_accent: Color32,
    /// The window behind the keys.
    pub stage: Color32,
    /// The face of a key.
    pub face: Color32,
    pub muted_face: Color32,
    pub text: Color32,
    pub text_muted: Color32,
    pub border: Color32,
    pub danger: Color32,
    pub focus: Color32,
    pub field: Color32,
    /// Edges of the bevel look: light, shadow, darkest.
    pub edge: [Color32; 3],
    /// Title bar from the top or left to the bottom or right.
    pub title: [Color32; 2],
    pub title_ink: Color32,
    /// The ring of the Luna look.
    pub ring: Color32,
}

fn rgb(value: u32) -> Color32 {
    Color32::from_rgb((value >> 16) as u8, (value >> 8) as u8, value as u8)
}

/// `over` on `under`, both in screen colors.
pub fn blend(over: Color32, under: Color32) -> Color32 {
    let [r, g, b, a] = over.to_srgba_unmultiplied();
    let share = a as f32 / 255.0;
    let mix = |top: u8, bottom: u8| (top as f32 * share + bottom as f32 * (1.0 - share)).round() as u8;
    Color32::from_rgb(mix(r, under.r()), mix(g, under.g()), mix(b, under.b()))
}

pub fn mix(a: Color32, b: Color32, share: f32) -> Color32 {
    let part = |x: u8, y: u8| (x as f32 + (y as f32 - x as f32) * share).round() as u8;
    Color32::from_rgb(part(a.r(), b.r()), part(a.g(), b.g()), part(a.b(), b.b()))
}

pub fn theme(id: &str) -> &'static ThemeData {
    THEMES.iter().find(|t| t.id == id).unwrap_or(&THEMES[0])
}

pub fn look(theme: &'static ThemeData, variant: &str) -> &'static Look {
    theme.looks.iter().find(|l| l.variant == variant).unwrap_or(&theme.looks[0])
}

impl Skin {
    pub fn build(theme_id: &str, variant: &str, dark: bool) -> Skin {
        let data = theme(theme_id);
        let look = look(data, variant);
        let colors = if dark { &look.dark } else { &look.light };
        let color = |i: usize| Color32::from_rgba_unmultiplied(colors[i][0], colors[i][1], colors[i][2], colors[i][3]);
        // accent, accent-hover, on-accent, canvas, surface-solid, surface-muted, text, text-muted, border, danger, focus, stage
        let base = if dark { Color32::BLACK } else { Color32::WHITE };
        // Not the canvas: some themes paint a wallpaper there.
        let canvas = blend(color(3), base);
        let surface = blend(color(4), canvas);
        let stage = blend(color(11), surface);
        let mut skin = Skin {
            form: Form::Plain,
            dark,
            radius: data.radius,
            accent: blend(color(0), surface),
            on_accent: color(2),
            stage,
            face: surface,
            muted_face: blend(color(5), stage),
            text: color(6),
            text_muted: blend(color(7), stage),
            border: blend(color(8), surface),
            danger: color(9),
            focus: color(10),
            field: surface,
            edge: [Color32::WHITE, Color32::GRAY, Color32::BLACK],
            title: [surface, surface],
            title_ink: color(6),
            ring: color(0),
        };
        let pick = |light: u32, night: u32| rgb(if dark { night } else { light });
        match theme_id {
            "standard" => {
                // The Standard theme puts the keys on its stage color.
                skin.stage = pick(0xffffff, 0x050505);
                skin.face = pick(0xf3f4f6, 0x111316);
                skin.title = [pick(0xf9fafb, 0x0a0a0a); 2];
            }
            "metro" => {
                skin.form = Form::Tiles;
                let tile = match look.variant {
                    "teal" => 0x0f705e,
                    "violet" => 0x6b429e,
                    "orange" => 0xa8420a,
                    _ => 0x0b62bb,
                };
                skin.accent = rgb(tile);
                skin.on_accent = Color32::WHITE;
                skin.face = pick(0xffffff, 0x203a55);
                skin.stage = pick(0xf2f4f7, 0x192d44);
                skin.title = [rgb(tile); 2];
                skin.title_ink = Color32::WHITE;
                skin.border = rgb(tile);
            }
            "chunky-90s" => {
                skin.form = Form::Bevel;
                // surface, light edge, shadow, title from, title to
                let (face, hi, shadow, from, to) = match (look.variant, dark) {
                    ("spruce", false) => (0xb7c4bc, 0xffffff, 0x6f7d75, 0x1f4d3a, 0x3c7a5e),
                    ("spruce", true) => (0x33403a, 0x7f8f86, 0x101010, 0x12362a, 0x2c5c47),
                    ("rose", false) => (0xd3c0c3, 0xffffff, 0x8c777b, 0x7a2e45, 0xa85872),
                    ("rose", true) => (0x45383b, 0x93807f, 0x101010, 0x571e30, 0x7c3c52),
                    ("brick", false) => (0xc9bda8, 0xffffff, 0x857a66, 0x7c1f10, 0xa8441f),
                    ("brick", true) => (0x433b30, 0x8f836f, 0x101010, 0x591409, 0x7d3115),
                    (_, false) => (0xc0c0c0, 0xffffff, 0x808080, 0x000080, 0x1260b8),
                    (_, true) => (0x3a3a3a, 0x8c8c8c, 0x141414, 0x101a6e, 0x1c4f94),
                };
                skin.face = rgb(face);
                skin.stage = rgb(face);
                skin.muted_face = rgb(face);
                skin.field = pick(0xffffff, 0x1e1e1e);
                skin.edge = [rgb(hi), rgb(shadow), Color32::BLACK];
                skin.title = [rgb(from), rgb(to)];
                skin.title_ink = Color32::WHITE;
                skin.accent = rgb(from);
                skin.on_accent = Color32::WHITE;
                skin.radius = 0.0;
            }
            "experience" => {
                skin.form = Form::Luna;
                let (from, to, ring, ink) = match (look.variant, dark) {
                    ("olive", false) => (0x63732f, 0x53632a, 0xb0bf7c, 0xffffff),
                    ("olive", true) => (0x5c6b3a, 0x3a4622, 0x7d9150, 0xffffff),
                    ("silver", false) => (0xffffff, 0xbfc1d1, 0xa9adc6, 0x14172b),
                    ("silver", true) => (0x6d7080, 0x474a57, 0x80859f, 0xffffff),
                    (_, false) => (0x2372dd, 0x054fcb, 0x8fb2ea, 0xffffff),
                    (_, true) => (0x44619c, 0x243a6b, 0x4c79c2, 0xffffff),
                };
                skin.title = [rgb(from), rgb(to)];
                skin.title_ink = rgb(ink);
                skin.ring = rgb(ring);
                skin.stage = pick(0xece9d8, 0x2e3036);
                skin.face = pick(0xf4f2e8, 0x42464f);
                skin.muted_face = pick(0xdedac8, 0x30333b);
                skin.field = pick(0xffffff, 0x16181c);
                skin.border = pick(0x003c74, 0x8fb0e0);
                skin.radius = 4.0;
            }
            _ => {
                skin.title = [skin.muted_face; 2];
            }
        }
        skin
    }

    /// Controls egui draws itself: text fields, lists, sliders, scroll bars.
    pub fn visuals(&self) -> egui::Visuals {
        let mut v = if self.dark { egui::Visuals::dark() } else { egui::Visuals::light() };
        let radius = CornerRadius::same(self.radius.min(8.0) as u8);
        v.override_text_color = Some(self.text);
        v.panel_fill = self.stage;
        v.window_fill = self.stage;
        v.extreme_bg_color = self.field;
        v.text_edit_bg_color = Some(self.field);
        v.faint_bg_color = self.muted_face;
        v.selection.bg_fill = self.accent;
        v.selection.stroke = Stroke::new(1.0, self.on_accent);
        v.window_corner_radius = radius;
        v.menu_corner_radius = radius;
        v.window_stroke = Stroke::new(1.0, self.border);
        v.error_fg_color = self.danger;
        for (widget, fill) in [
            (&mut v.widgets.noninteractive, self.stage),
            (&mut v.widgets.inactive, self.face),
            (&mut v.widgets.hovered, self.muted_face),
            (&mut v.widgets.active, self.muted_face),
            (&mut v.widgets.open, self.muted_face),
        ] {
            widget.bg_fill = fill;
            widget.weak_bg_fill = fill;
            widget.bg_stroke = Stroke::new(1.0, self.border);
            widget.corner_radius = radius;
            widget.fg_stroke = Stroke::new(1.0, self.text);
        }
        v.widgets.hovered.bg_stroke = Stroke::new(1.0, self.focus);
        v
    }
}

/// A vertical (or horizontal) two-color gradient.
pub fn gradient(painter: &Painter, rect: Rect, from: Color32, to: Color32, horizontal: bool) {
    let mut mesh = Mesh::default();
    let corners = [rect.left_top(), rect.right_top(), rect.right_bottom(), rect.left_bottom()];
    let colors = if horizontal { [from, to, to, from] } else { [from, from, to, to] };
    for (position, color) in corners.iter().zip(colors) {
        mesh.colored_vertex(*position, color);
    }
    mesh.add_triangle(0, 1, 2);
    mesh.add_triangle(0, 2, 3);
    painter.add(Shape::mesh(mesh));
}

fn corner_lines(painter: &Painter, rect: Rect, top_left: Color32, bottom_right: Color32) {
    let (a, b) = (rect.left_top(), rect.right_bottom());
    let line = |from: Pos2, to: Pos2, color: Color32| {
        painter.rect_filled(Rect::from_two_pos(from, to), 0.0, color);
    };
    line(a, Pos2::new(b.x, a.y + 1.0), top_left);
    line(a, Pos2::new(a.x + 1.0, b.y), top_left);
    line(Pos2::new(a.x, b.y - 1.0), b, bottom_right);
    line(Pos2::new(b.x - 1.0, a.y), b, bottom_right);
}

/// The two-pixel edge of Windows 95, raised or pressed in.
pub fn bevel(painter: &Painter, rect: Rect, skin: &Skin, sunken: bool) {
    let rect = rect.round_ui();
    let [hi, shadow, dark] = skin.edge;
    if sunken {
        corner_lines(painter, rect, shadow, hi);
        corner_lines(painter, rect.shrink(1.0), dark, mix(skin.face, hi, 0.4));
    } else {
        corner_lines(painter, rect, hi, dark);
        corner_lines(painter, rect.shrink(1.0), mix(skin.face, hi, 0.45), shadow);
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Digit,
    Function,
    /// The main action, such as "=".
    Accent,
    /// Flat until touched: memory keys and bar buttons.
    Quiet,
}

#[derive(Clone, Copy, Default)]
pub struct Touch {
    pub hovered: bool,
    pub down: bool,
    /// A switch that is on.
    pub selected: bool,
    pub disabled: bool,
    pub focused: bool,
}

/// Paints the surface of a key and returns the color of its label.
pub fn key_surface(painter: &Painter, rect: Rect, skin: &Skin, kind: Kind, touch: Touch) -> Color32 {
    let radius = CornerRadius::same(skin.radius.min(rect.height() / 2.0) as u8);
    let hover = |fill: Color32| if touch.hovered && !touch.disabled { mix(fill, skin.text, 0.08) } else { fill };
    let pressed = |fill: Color32| if touch.down && !touch.disabled { mix(fill, skin.text, 0.18) } else { fill };
    let mut ink = match kind {
        Kind::Accent => skin.on_accent,
        _ => skin.text,
    };
    let quiet_idle = kind == Kind::Quiet && !touch.hovered && !touch.down && !touch.selected;
    match skin.form {
        Form::Bevel => {
            if !quiet_idle {
                painter.rect_filled(rect, 0.0, skin.face);
                bevel(painter, rect, skin, touch.down || touch.selected);
            }
            ink = skin.text;
            if kind == Kind::Accent {
                // The default button of the era: a dark frame around it.
                painter.rect_stroke(rect, 0.0, Stroke::new(1.0, skin.edge[2]), StrokeKind::Outside);
            }
        }
        Form::Luna => {
            if !quiet_idle {
                let top = pressed(mix(skin.face, if skin.dark { Color32::WHITE } else { Color32::WHITE }, if skin.dark { 0.10 } else { 0.85 }));
                let bottom = pressed(skin.muted_face);
                painter.rect_filled(rect, 3, bottom);
                gradient(painter, rect.shrink(1.5), top, bottom, false);
                painter.rect_stroke(rect, 3, Stroke::new(1.0, skin.border), StrokeKind::Inside);
                let ring = if touch.hovered { Some(rgb(0xf7b53b)) } else if kind == Kind::Accent || touch.selected { Some(skin.ring) } else { None };
                if let Some(ring) = ring {
                    painter.rect_stroke(rect.shrink(1.5), 2, Stroke::new(2.0, ring), StrokeKind::Inside);
                }
            }
            ink = skin.text;
        }
        Form::Tiles => {
            let fill = match kind {
                Kind::Accent => skin.accent,
                Kind::Digit => skin.face,
                Kind::Function => mix(skin.face, skin.stage, 0.65),
                Kind::Quiet => skin.stage,
            };
            painter.rect_filled(rect, 0.0, pressed(hover(if touch.selected { skin.accent } else { fill })));
            if kind != Kind::Quiet {
                painter.rect_stroke(rect, 0.0, Stroke::new(1.0, skin.border), StrokeKind::Inside);
            }
            if touch.selected {
                ink = skin.on_accent;
            }
        }
        Form::Plain => {
            let fill = match kind {
                Kind::Accent => Some(skin.accent),
                Kind::Digit => Some(skin.face),
                Kind::Function => Some(mix(skin.face, skin.stage, 0.45)),
                Kind::Quiet => (!quiet_idle).then_some(skin.muted_face),
            };
            if let Some(fill) = fill {
                painter.rect_filled(rect, radius, pressed(hover(fill)));
            }
            if matches!(kind, Kind::Digit | Kind::Function) {
                painter.rect_stroke(rect, radius, Stroke::new(1.0, skin.border), StrokeKind::Inside);
            }
            if touch.selected {
                painter.rect_stroke(rect, radius, Stroke::new(2.0, skin.accent), StrokeKind::Inside);
            }
        }
    }
    if touch.focused {
        painter.rect_stroke(rect.expand(1.0), radius, Stroke::new(2.0, skin.focus), StrokeKind::Outside);
    }
    if touch.disabled {
        ink = mix(ink, skin.stage, 0.6);
    }
    ink
}

#[cfg(test)]
mod tests {
    use super::*;

    fn luminance(color: Color32) -> f32 {
        let part = |v: u8| {
            let share = v as f32 / 255.0;
            if share <= 0.03928 {
                share / 12.92
            } else {
                ((share + 0.055) / 1.055).powf(2.4)
            }
        };
        0.2126 * part(color.r()) + 0.7152 * part(color.g()) + 0.0722 * part(color.b())
    }

    fn contrast(a: Color32, b: Color32) -> f32 {
        let (x, y) = (luminance(a), luminance(b));
        (x.max(y) + 0.05) / (x.min(y) + 0.05)
    }

    #[test]
    fn every_theme_and_variant_stays_readable_light_and_dark() {
        let mut weak = Vec::new();
        for data in THEMES {
            for variant in data.looks {
                for dark in [false, true] {
                    let s = Skin::build(data.id, variant.variant, dark);
                    let at = format!("{}/{}/{}", data.id, variant.variant, if dark { "dark" } else { "light" });
                    let text = blend(s.text, s.stage);
                    for (what, ink, ground) in [
                        ("text on the window", text, s.stage),
                        ("text on a key", blend(s.text, s.face), s.face),
                        ("text on a function key", blend(s.text, mix(s.face, s.stage, 0.45)), mix(s.face, s.stage, 0.45)),
                    ] {
                        let ratio = contrast(ink, ground);
                        if ratio < 4.5 {
                            weak.push(format!("{at}: {what} {ratio:.1}"));
                        }
                    }
                    // The label of the main key; Bevel and Luna write it in the text color.
                    if matches!(s.form, Form::Plain | Form::Tiles) {
                        let ratio = contrast(blend(s.on_accent, s.accent), s.accent);
                        if ratio < 3.0 {
                            weak.push(format!("{at}: main key {ratio:.1}"));
                        }
                    }
                }
            }
        }
        assert!(weak.is_empty(), "{} weak places:\n{}", weak.len(), weak.join("\n"));
    }

    #[test]
    fn dark_is_dark_and_light_is_light() {
        for data in THEMES {
            for variant in data.looks {
                let light = Skin::build(data.id, variant.variant, false);
                let night = Skin::build(data.id, variant.variant, true);
                assert!(luminance(night.stage) < luminance(light.stage), "{}/{}", data.id, variant.variant);
            }
        }
    }
}
