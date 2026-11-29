//! A developer aid: write a picture of the window as a PNG, without any
//! screen capture of other programs.

use eframe::egui::ColorImage;
use std::io::Write;

fn crc(data: &[u8]) -> u32 {
    let mut value = 0xffff_ffffu32;
    for &byte in data {
        value ^= byte as u32;
        for _ in 0..8 {
            value = (value >> 1) ^ (0xedb8_8320 & (0u32.wrapping_sub(value & 1)));
        }
    }
    !value
}

fn chunk(out: &mut Vec<u8>, kind: &[u8; 4], body: &[u8]) {
    out.extend((body.len() as u32).to_be_bytes());
    let mut data = kind.to_vec();
    data.extend_from_slice(body);
    out.extend_from_slice(&data);
    out.extend(crc(&data).to_be_bytes());
}

/// An uncompressed PNG (stored deflate blocks), which needs no library.
pub fn write_png(path: &std::path::Path, image: &ColorImage) -> std::io::Result<()> {
    let [width, height] = image.size;
    let mut raw = Vec::with_capacity((width * 3 + 1) * height);
    for row in image.pixels.chunks(width) {
        raw.push(0);
        for pixel in row {
            raw.extend([pixel.r(), pixel.g(), pixel.b()]);
        }
    }
    let mut stream = vec![0x78, 0x01];
    let mut blocks = raw.chunks(65_535).peekable();
    while let Some(block) = blocks.next() {
        stream.push(u8::from(blocks.peek().is_none()));
        stream.extend((block.len() as u16).to_le_bytes());
        stream.extend((!(block.len() as u16)).to_le_bytes());
        stream.extend_from_slice(block);
    }
    let (mut a, mut b) = (1u32, 0u32);
    for &byte in &raw {
        a = (a + byte as u32) % 65_521;
        b = (b + a) % 65_521;
    }
    stream.extend(((b << 16) | a).to_be_bytes());
    let mut out = b"\x89PNG\r\n\x1a\n".to_vec();
    let mut header = Vec::new();
    header.extend((width as u32).to_be_bytes());
    header.extend((height as u32).to_be_bytes());
    header.extend([8, 2, 0, 0, 0]);
    chunk(&mut out, b"IHDR", &header);
    chunk(&mut out, b"IDAT", &stream);
    chunk(&mut out, b"IEND", &[]);
    std::fs::File::create(path)?.write_all(&out)
}
