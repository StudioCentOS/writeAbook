//! Test di integrazione sul binario vero.
//!
//! Provano il cablaggio in `main`: con `--manifest` e senza `--font` il
//! comando deve fermarsi senza scrivere il PDF. Il percorso storico senza
//! manifest resta libero, con il solo avviso a video.

use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

fn crc32(data: &[u8]) -> u32 {
    let mut crc = 0xFFFF_FFFFu32;
    for &byte in data {
        crc ^= byte as u32;
        for _ in 0..8 {
            crc = if crc & 1 != 0 {
                (crc >> 1) ^ 0xEDB8_8320
            } else {
                crc >> 1
            };
        }
    }
    !crc
}

fn png_chunk(kind: &[u8; 4], data: &[u8], out: &mut Vec<u8>) {
    out.extend_from_slice(&(data.len() as u32).to_be_bytes());
    out.extend_from_slice(kind);
    out.extend_from_slice(data);
    let mut crc_data = Vec::with_capacity(4 + data.len());
    crc_data.extend_from_slice(kind);
    crc_data.extend_from_slice(data);
    out.extend_from_slice(&crc32(&crc_data).to_be_bytes());
}

fn adler32(data: &[u8]) -> u32 {
    let (mut a, mut b) = (1u32, 0u32);
    for &byte in data {
        a = (a + byte as u32) % 65521;
        b = (b + a) % 65521;
    }
    (b << 16) | a
}

/// Scrive una PNG 4x4 blu con IDAT in zlib senza compressione, sufficiente
/// per `image::open` e accettata dal filtro estensioni del percorso storico.
fn write_png(path: &Path) {
    let (width, height) = (4u32, 4u32);
    let mut row = vec![0u8];
    row.extend(std::iter::repeat_n([0, 0, 255], width as usize).flatten());
    let mut raw = Vec::with_capacity(row.len() * height as usize);
    for _ in 0..height {
        raw.extend_from_slice(&row);
    }
    let mut idat = vec![0x78u8, 0x01];
    idat.push(1u8);
    idat.extend_from_slice(&(raw.len() as u16).to_le_bytes());
    idat.extend_from_slice(&(!(raw.len() as u16)).to_le_bytes());
    idat.extend_from_slice(&raw);
    idat.extend_from_slice(&adler32(&raw).to_be_bytes());

    let mut bytes = vec![0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A];
    let mut ihdr = Vec::new();
    ihdr.extend_from_slice(&width.to_be_bytes());
    ihdr.extend_from_slice(&height.to_be_bytes());
    ihdr.extend_from_slice(&[8, 2, 0, 0, 0]);
    png_chunk(b"IHDR", &ihdr, &mut bytes);
    png_chunk(b"IDAT", &idat, &mut bytes);
    png_chunk(b"IEND", &[], &mut bytes);
    fs::write(path, bytes).expect("scrittura png di prova");
}

fn fixture_dir(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!(
        "kdp-builder-cli-test-{}-{}",
        std::process::id(),
        name
    ));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).expect("creazione cartella di prova");
    dir
}

fn write_manifest(dir: &Path) {
    let manifest = r#"{
  "spec": { "pageWidthMm": 155.575, "pageHeightMm": 234.95, "dpi": 300, "minPrintPages": 2 },
  "pages": [ { "id": "p1", "image": "tavola.png" } ]
}"#;
    fs::write(dir.join("manifest.json"), manifest).expect("scrittura manifest di prova");
}

#[test]
fn manifest_without_font_fails_and_writes_no_pdf() {
    let dir = fixture_dir("manifest-senza-font");
    write_png(&dir.join("tavola.png"));
    write_manifest(&dir);
    let output_pdf = dir.join("senza-font.pdf");

    let output = Command::new(env!("CARGO_BIN_EXE_kdp-builder"))
        .arg("--input-dir")
        .arg(&dir)
        .arg("--output")
        .arg(&output_pdf)
        .arg("--manifest")
        .arg(dir.join("manifest.json"))
        .arg("--min-pages")
        .arg("2")
        .output()
        .expect("avvio del builder");

    assert!(
        !output.status.success(),
        "con --manifest e senza --font il comando deve fallire: {}",
        String::from_utf8_lossy(&output.stderr)
    );
    let stderr = String::from_utf8_lossy(&output.stderr);
    assert!(
        stderr.contains("obbligatorio"),
        "errore atteso sul font obbligatorio, ricevuto: {stderr}"
    );
    assert!(!output_pdf.exists(), "il PDF non deve essere scritto");

    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn legacy_path_without_font_still_builds_pdf() {
    let dir = fixture_dir("legacy-senza-font");
    write_png(&dir.join("tavola.png"));
    let output_pdf = dir.join("legacy.pdf");

    let output = Command::new(env!("CARGO_BIN_EXE_kdp-builder"))
        .arg("--input-dir")
        .arg(&dir)
        .arg("--output")
        .arg(&output_pdf)
        .arg("--min-pages")
        .arg("2")
        .output()
        .expect("avvio del builder");

    assert!(
        output.status.success(),
        "il percorso storico senza font deve restare libero: {}",
        String::from_utf8_lossy(&output.stderr)
    );
    assert!(output_pdf.exists(), "il PDF storico deve esistere");

    let _ = fs::remove_dir_all(&dir);
}
