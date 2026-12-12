use anyhow::{Context, Result};
use clap::{Parser, ValueEnum};
use ::image::{imageops::FilterType, DynamicImage};
use printpdf::*;
use serde::Deserialize;
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::BufWriter;
use std::path::PathBuf;

// Dimensioni KDP 6"x9" con bleed (0.125" esterno, sopra, sotto) -> 6.125" x 9.25"
const PAGE_WIDTH_MM: f32 = 155.575;
const PAGE_HEIGHT_MM: f32 = 234.95;
const DPI: f32 = 300.0;

// Pixel target a 300 DPI reali
const TARGET_W_PX: u32 = 1838;
const TARGET_H_PX: u32 = 2775;

#[derive(Copy, Clone, PartialEq, Eq, ValueEnum)]
enum Mode {
    Comic,
    Coloring,
}

#[derive(Parser)]
#[command(name = "kdp-builder", about = "Generatore PDF 300 DPI per Amazon KDP in Rust")]
struct Args {
    /// Cartella contenente le immagini (es. EP01_001.png)
    #[arg(short, long)]
    input_dir: PathBuf,

    /// File PDF di output
    #[arg(short, long)]
    output: PathBuf,

    /// Modalità: comic (fumetto) o coloring (album da colorare)
    #[arg(short, long, value_enum, default_value_t = Mode::Comic)]
    mode: Mode,

    /// File JSON opzionale con i dialoghi/didascalie
    #[arg(short, long)]
    dialogues: Option<PathBuf>,
}

#[derive(Deserialize)]
struct DialogueEntry {
    file: String,
    caption: String,
}

fn load_dialogues(path: Option<PathBuf>) -> Result<HashMap<String, String>> {
    let mut map = HashMap::new();
    if let Some(p) = path {
        let raw = fs::read_to_string(&p).with_context(|| format!("Errore lettura {:?}", p))?;
        let entries: Vec<DialogueEntry> = serde_json::from_str(&raw)?;
        for e in entries {
            map.insert(e.file, e.caption);
        }
    }
    Ok(map)
}

fn prepare_image(img: DynamicImage, mode: Mode) -> (Vec<u8>, ColorSpace) {
    let resized = img.resize_to_fill(TARGET_W_PX, TARGET_H_PX, FilterType::Lanczos3);

    match mode {
        Mode::Comic => (resized.to_rgb8().into_raw(), ColorSpace::Rgb),
        Mode::Coloring => {
            let mut gray = resized.to_luma8();
            for pixel in gray.pixels_mut() {
                pixel[0] = if pixel[0] > 180 {
                    255
                } else if pixel[0] < 75 {
                    0
                } else {
                    pixel[0]
                };
            }
            (gray.into_raw(), ColorSpace::Greyscale)
        }
    }
}

fn main() -> Result<()> {
    let args = Args::parse();
    let dialogues = load_dialogues(args.dialogues)?;

    let mut files: Vec<PathBuf> = fs::read_dir(&args.input_dir)?
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| {
            matches!(
                p.extension()
                    .and_then(|s| s.to_str())
                    .map(|s| s.to_lowercase())
                    .as_deref(),
                Some("png" | "jpg" | "jpeg")
            )
        })
        .collect();
    files.sort();

    anyhow::ensure!(
        !files.is_empty(),
        "Nessuna immagine trovata in {:?}",
        args.input_dir
    );

    let (doc, first_page, first_layer) = PdfDocument::new(
        "writeAbook - KDP Print Ready",
        Mm(PAGE_WIDTH_MM),
        Mm(PAGE_HEIGHT_MM),
        "Layer 1",
    );
    let font = doc.add_builtin_font(BuiltinFont::HelveticaBold)?;

    for (idx, path) in files.iter().enumerate() {
        let (page, layer) = if idx == 0 {
            (first_page, first_layer)
        } else {
            doc.add_page(Mm(PAGE_WIDTH_MM), Mm(PAGE_HEIGHT_MM), "Layer 1")
        };

        let current_layer = doc.get_page(page).get_layer(layer);
        let img = ::image::open(path).with_context(|| format!("Impossibile aprire {:?}", path))?;
        let (raw_bytes, color_space) = prepare_image(img, args.mode);

        let image_xobj = ImageXObject {
            width: Px(TARGET_W_PX as usize),
            height: Px(TARGET_H_PX as usize),
            color_space,
            bits_per_component: ColorBits::Bit8,
            interpolate: true,
            image_data: raw_bytes,
            image_filter: None,
            clipping_bbox: None,
            smask: None,
        };

        let pdf_img = Image::from(image_xobj);
        pdf_img.add_to_layer(
            current_layer.clone(),
            ImageTransform {
                translate_x: Some(Mm(0.0)),
                translate_y: Some(Mm(0.0)),
                dpi: Some(DPI),
                ..Default::default()
            },
        );

        if args.mode == Mode::Comic {
            if let Some(fname) = path.file_name().and_then(|s| s.to_str()) {
                if let Some(text) = dialogues.get(fname) {
                    current_layer.set_fill_color(Color::Rgb(Rgb::new(1.0, 1.0, 1.0, None)));
                    current_layer.use_text(text, 13.0, Mm(16.0), Mm(18.0), &font);
                }
            }
        }

        if args.mode == Mode::Coloring {
            doc.add_page(Mm(PAGE_WIDTH_MM), Mm(PAGE_HEIGHT_MM), "Blank Back");
        }
    }

    let out_file = File::create(&args.output)?;
    doc.save(&mut BufWriter::new(out_file))?;
    println!(
        "PDF KDP generato con successo: {:?} ({} tavole)",
        args.output,
        files.len()
    );
    Ok(())
}
