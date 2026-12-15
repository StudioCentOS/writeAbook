use ::image::{imageops::FilterType, DynamicImage};
use anyhow::{Context, Result};
use clap::{Parser, ValueEnum};
use printpdf::*;
use serde::Deserialize;
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::BufWriter;
use std::path::{Path, PathBuf};

// Dimensioni KDP 6"x9" con bleed (0.125" esterno, sopra, sotto) -> 6.125" x 9.25"
const PAGE_WIDTH_MM: f32 = 155.575;
const PAGE_HEIGHT_MM: f32 = 234.95;
const DPI: f32 = 300.0;

// Pixel target a 300 DPI reali
const TARGET_W_PX: u32 = 1838;
const TARGET_H_PX: u32 = 2775;

const DEFAULT_MIN_PRINT_PAGES: u32 = 24;

#[derive(Copy, Clone, PartialEq, Eq, ValueEnum)]
enum Mode {
    Comic,
    Coloring,
}

#[derive(Parser)]
#[command(
    name = "kdp-builder",
    about = "Generatore PDF 300 DPI per Amazon KDP in Rust"
)]
struct Args {
    /// Cartella contenente le immagini (es. pages/ep01-p001.png)
    #[arg(short, long)]
    input_dir: PathBuf,

    /// File PDF di output
    #[arg(short, long)]
    output: PathBuf,

    /// Modalità: comic (fumetto) o coloring (album da colorare)
    #[arg(short, long, value_enum, default_value_t = Mode::Comic)]
    mode: Mode,

    /// Manifest kdp-manifest.v1.json esportato dall'app
    #[arg(long)]
    manifest: Option<PathBuf>,

    /// File JSON opzionale con i dialoghi/didascalie (formato storico, senza manifest)
    #[arg(long)]
    dialogues: Option<PathBuf>,

    /// Font TTF da incorporare nel PDF (obbligatorio con --manifest per la stampa KDP definitiva)
    #[arg(long)]
    font: Option<PathBuf>,

    /// Numero minimo di pagine di stampa richiesto da KDP
    #[arg(long, default_value_t = DEFAULT_MIN_PRINT_PAGES)]
    min_pages: u32,
}

#[derive(Deserialize)]
struct DialogueEntry {
    file: String,
    caption: String,
}

#[derive(Deserialize)]
struct Manifest {
    spec: ManifestSpec,
    #[serde(default)]
    metadata: Option<ManifestMetadata>,
    #[serde(default)]
    pages: Vec<ManifestPage>,
}

#[derive(Deserialize, Default, Clone)]
struct ManifestMetadata {
    #[serde(default)]
    title: String,
    #[serde(default)]
    subtitle: String,
    #[serde(default)]
    author: String,
    #[serde(default, rename = "seriesName")]
    series_name: String,
    #[serde(default, rename = "volumeNumber")]
    volume_number: u32,
}

impl ManifestMetadata {
    fn display_title(&self) -> String {
        let title = self.title.trim();
        if title.is_empty() {
            "Fumetto".to_string()
        } else {
            title.to_string()
        }
    }
}

#[derive(Deserialize)]
struct ManifestSpec {
    #[serde(rename = "pageWidthMm")]
    page_width_mm: f32,
    #[serde(rename = "pageHeightMm")]
    page_height_mm: f32,
    #[serde(default = "default_dpi")]
    dpi: f32,
    #[serde(rename = "minPrintPages")]
    min_print_pages: Option<u32>,
}

fn default_dpi() -> f32 {
    DPI
}

#[derive(Deserialize, Clone, Default)]
struct ManifestPage {
    #[serde(default)]
    id: String,
    #[serde(default)]
    image: String,
    #[serde(default)]
    balloons: Vec<ManifestBalloon>,
    #[serde(default)]
    captions: Vec<ManifestCaption>,
    #[serde(default)]
    sfx: Vec<ManifestSfx>,
}

#[derive(Deserialize, Clone)]
struct ManifestBalloon {
    #[serde(default)]
    speaker: String,
    #[serde(default)]
    text: String,
    #[serde(default = "half")]
    x: f32,
    #[serde(default = "half")]
    y: f32,
    #[serde(default = "default_balloon_width")]
    width: f32,
    #[serde(default = "default_balloon_height")]
    height: f32,
    #[serde(default)]
    style: String,
}

fn half() -> f32 {
    0.5
}

fn default_balloon_width() -> f32 {
    0.34
}

fn default_balloon_height() -> f32 {
    0.14
}

#[derive(Deserialize, Clone)]
struct ManifestCaption {
    #[serde(default)]
    text: String,
    #[serde(default)]
    position: String,
}

#[derive(Deserialize, Clone)]
struct ManifestSfx {
    #[serde(default)]
    text: String,
    #[serde(default = "half")]
    x: f32,
    #[serde(default = "half")]
    y: f32,
}

struct PageJob {
    path: PathBuf,
    label: String,
    page: ManifestPage,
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

fn images_from_dir(input_dir: &Path) -> Result<Vec<PathBuf>> {
    let mut files: Vec<PathBuf> = fs::read_dir(input_dir)
        .with_context(|| format!("Cartella non leggibile: {:?}", input_dir))?
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| {
            matches!(
                p.extension()
                    .and_then(|s| s.to_str())
                    .map(|s| s.to_lowercase())
                    .as_deref(),
                Some("png" | "jpg" | "jpeg" | "webp")
            )
        })
        .collect();
    files.sort();
    Ok(files)
}

fn jobs_from_manifest(
    input_dir: &Path,
    manifest_path: &Path,
) -> Result<(ManifestSpec, Option<ManifestMetadata>, Vec<PageJob>)> {
    let raw = fs::read_to_string(manifest_path)
        .with_context(|| format!("Manifest non leggibile: {:?}", manifest_path))?;
    let manifest: Manifest = serde_json::from_str(&raw)
        .with_context(|| format!("Manifest JSON non valido: {:?}", manifest_path))?;

    anyhow::ensure!(
        !manifest.pages.is_empty(),
        "Il manifest non contiene tavole: {:?}",
        manifest_path
    );
    anyhow::ensure!(
        manifest.spec.page_width_mm > 0.0 && manifest.spec.page_height_mm > 0.0,
        "Dimensioni pagina non valide nel manifest"
    );

    let mut jobs = Vec::with_capacity(manifest.pages.len());
    let mut missing = Vec::new();
    for page in manifest.pages {
        let relative = if page.image.trim().is_empty() {
            String::new()
        } else {
            page.image.trim().to_string()
        };
        let path = input_dir.join(&relative);
        if relative.is_empty() || !path.is_file() {
            missing.push(if relative.is_empty() {
                format!("tavola {} senza percorso immagine", page.id)
            } else {
                relative
            });
            continue;
        }
        let label = if page.id.is_empty() {
            path.file_name()
                .and_then(|s| s.to_str())
                .unwrap_or("tavola")
                .to_string()
        } else {
            page.id.clone()
        };
        jobs.push(PageJob { path, label, page });
    }

    anyhow::ensure!(
        missing.is_empty(),
        "Immagini mancanti nel pacchetto: {}",
        missing.join(", ")
    );

    Ok((manifest.spec, manifest.metadata, jobs))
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

fn wrap_text(text: &str, max_chars: usize) -> Vec<String> {
    let limit = max_chars.max(8);
    let mut lines = Vec::new();
    for paragraph in text.split('\n') {
        let mut current = String::new();
        for word in paragraph.split_whitespace() {
            if current.is_empty() {
                current.push_str(word);
            } else if current.chars().count() + 1 + word.chars().count() <= limit {
                current.push(' ');
                current.push_str(word);
            } else {
                lines.push(current);
                current = word.to_string();
            }
        }
        if !current.is_empty() {
            lines.push(current);
        }
    }
    if lines.is_empty() {
        lines.push(String::new());
    }
    lines
}

fn clamp_unit(value: f32) -> f32 {
    if value.is_finite() {
        value.clamp(0.0, 1.0)
    } else {
        0.5
    }
}

/// Altezza di riga del testo nei palloncini, in mm.
const BALLOON_LINE_HEIGHT_MM: f32 = 4.2;

/// Vero quando il blocco di testo non entra nel palloncino, margine incluso.
/// Estratto per i test: senza, togliere il controllo lascerebbe la suite verde
/// e il testo tornerebbe a essere troncato in silenzio.
fn balloon_text_overflows(lines_len: usize, box_height_mm: f32) -> bool {
    lines_len as f32 * BALLOON_LINE_HEIGHT_MM > box_height_mm - 2.0
}

/// Righe massime della didascalia storica in fondo pagina: prima banda a
/// 18 mm, passo di 4.6 mm, mai sotto quota 4 mm.
fn legacy_caption_fits(lines_len: usize) -> bool {
    lines_len <= 4
}

/// Quota inferiore della banda di una didascalia, in mm dal bordo inferiore.
/// Le bande sullo stesso lato si impilano: `used_same_side` è la somma delle
/// altezze (con margine) delle bande già disegnate su quel lato.
fn caption_band_bottom(
    basso: bool,
    page_height: f32,
    band_height: f32,
    used_same_side: f32,
) -> f32 {
    if basso {
        4.0 + used_same_side
    } else {
        page_height - 4.0 - used_same_side - band_height
    }
}

/// Con il manifest il font TTF è obbligatorio: senza, il PDF uscirebbe con
/// Helvetica non incorporato e la stampa definitiva rischia il carattere
/// sostituito. Il percorso storico senza manifest resta avvisato a parole.
fn require_embedded_font(manifest: bool, font: &Option<PathBuf>) -> Result<()> {
    anyhow::ensure!(
        !manifest || font.is_some(),
        "Con --manifest il font TTF e obbligatorio (--font): senza, il PDF KDP \
         userebbe Helvetica non incorporato e la stampa definitiva rischia la \
         sostituzione del carattere."
    );
    Ok(())
}

/// Intervallo ammesso per misure e DPI dal manifest. Sotto il minimo i clamp
/// di impaginazione avrebbero intervalli invertiti e andrebbero in panico.
fn validate_page_spec(page_width_mm: f32, page_height_mm: f32, dpi: f32) -> Result<()> {
    anyhow::ensure!(
        page_width_mm.is_finite() && (24.0..=500.0).contains(&page_width_mm),
        "Larghezza pagina fuori intervallo ammesso (24-500 mm): {} mm",
        page_width_mm
    );
    anyhow::ensure!(
        page_height_mm.is_finite() && (24.0..=800.0).contains(&page_height_mm),
        "Altezza pagina fuori intervallo ammesso (24-800 mm): {} mm",
        page_height_mm
    );
    anyhow::ensure!(
        dpi.is_finite() && (72.0..=1200.0).contains(&dpi),
        "DPI fuori intervallo ammesso (72-1200): {}",
        dpi
    );
    Ok(())
}

fn fill_page(
    layer: &PdfLayerReference,
    font: &IndirectFontRef,
    page_width: f32,
    page_height: f32,
    page: &ManifestPage,
) -> Result<()> {
    let text_color = Color::Rgb(Rgb::new(0.11, 0.10, 0.09, None));
    let balloon_fill = Color::Rgb(Rgb::new(1.0, 0.99, 0.96, None));
    let caption_fill = Color::Rgb(Rgb::new(1.0, 1.0, 1.0, None));

    // Altezze già occupate dalle bande tratte, per lato. Senza impilamento
    // due didascalie sullo stesso lato finivano alla stessa quota e la
    // seconda copriva il testo della prima.
    let mut alto_used = 0.0f32;
    let mut basso_used = 0.0f32;
    for caption in &page.captions {
        if caption.text.trim().is_empty() {
            continue;
        }
        let band_width = page_width - 8.0;
        let max_chars = ((band_width / 2.6).floor() as usize).max(12);
        let lines = wrap_text(&caption.text, max_chars);
        let band_height = 6.0 + lines.len() as f32 * 4.6;
        let is_basso = caption.position == "basso";
        let used_same_side = if is_basso { basso_used } else { alto_used };
        let band_bottom = caption_band_bottom(is_basso, page_height, band_height, used_same_side);
        anyhow::ensure!(
            band_bottom >= 2.0 && band_bottom + band_height <= page_height - 2.0,
            "Didascalie troppo alte per la pagina (lato {}): riduci i testi o il numero di didascalie su questa tavola",
            if is_basso { "basso" } else { "alto" }
        );
        layer.set_fill_color(caption_fill.clone());
        layer.add_rect(Rect::new(
            Mm(4.0),
            Mm(band_bottom),
            Mm(page_width - 4.0),
            Mm((band_bottom + band_height).min(page_height)),
        ));
        layer.set_fill_color(text_color.clone());
        let mut baseline = band_bottom + band_height - 4.4;
        for line in lines {
            layer.use_text(&line, 10.0, Mm(6.0), Mm(baseline.max(2.0)), font);
            baseline -= 4.6;
        }
        if is_basso {
            basso_used += band_height + 2.0;
        } else {
            alto_used += band_height + 2.0;
        }
    }

    for balloon in &page.balloons {
        let text = balloon.text.trim();
        if text.is_empty() {
            continue;
        }
        let center_x = clamp_unit(balloon.x) * page_width;
        let center_y = (1.0 - clamp_unit(balloon.y)) * page_height;
        // Tetto a pagina meno margini: oltre, i clamp di left/top avrebbero
        // minimo maggiore del massimo e andrebbero in panico su manifest
        // scritti a mano con width o height prossimi a 1.
        let width =
            (clamp_unit(balloon.width) * page_width).clamp(12.0, (page_width - 4.0).max(12.0));
        let height =
            (clamp_unit(balloon.height) * page_height).clamp(9.0, (page_height - 4.0).max(9.0));
        let left = (center_x - width / 2.0).clamp(2.0, page_width - width - 2.0);
        let top = (center_y + height / 2.0).clamp(height + 2.0, page_height - 2.0);
        let bottom = (top - height).max(2.0);

        layer.set_fill_color(balloon_fill.clone());
        layer.add_rect(Rect::new(
            Mm(left),
            Mm(bottom),
            Mm((left + width).min(page_width - 2.0)),
            Mm(top),
        ));

        let full_text = match balloon.style.as_str() {
            "didascalia" => text.to_string(),
            "urlo" => {
                if balloon.speaker.trim().is_empty() {
                    text.to_uppercase()
                } else {
                    format!("{}: {}", balloon.speaker.trim(), text.to_uppercase())
                }
            }
            _ => {
                if balloon.speaker.trim().is_empty() {
                    text.to_string()
                } else {
                    format!("{}: {}", balloon.speaker.trim(), text)
                }
            }
        };
        let max_chars = ((width - 4.0) / 2.3).floor().max(8.0) as usize;
        let lines = wrap_text(&full_text, max_chars);
        let line_height = BALLOON_LINE_HEIGHT_MM;
        let block_height = lines.len() as f32 * line_height;
        // Mai troncare in silenzio: meglio fermarsi qui che stampare un
        // palloncino con le ultime righe tagliate.
        anyhow::ensure!(
            !balloon_text_overflows(lines.len(), height),
            "Testo troppo lungo per il palloncino ({} righe in {} mm di altezza): accorcia il testo o allarga il palloncino",
            lines.len(),
            height as i32
        );
        let mut baseline = bottom + (height + block_height) / 2.0 - line_height;
        layer.set_fill_color(text_color.clone());
        for line in lines {
            if baseline < bottom + 1.0 {
                break;
            }
            layer.use_text(&line, 9.0, Mm(left + 2.0), Mm(baseline), font);
            baseline -= line_height;
        }
    }

    for effect in &page.sfx {
        if effect.text.trim().is_empty() {
            continue;
        }
        let x = (clamp_unit(effect.x) * page_width).clamp(4.0, page_width - 8.0);
        let y = ((1.0 - clamp_unit(effect.y)) * page_height).clamp(4.0, page_height - 4.0);
        layer.set_fill_color(Color::Rgb(Rgb::new(0.70, 0.27, 0.16, None)));
        layer.use_text(effect.text.to_uppercase(), 16.0, Mm(x), Mm(y), font);
    }
    Ok(())
}

fn add_page(
    doc: &PdfDocumentReference,
    page_width: f32,
    page_height: f32,
) -> (PdfPageIndex, PdfLayerIndex) {
    doc.add_page(Mm(page_width), Mm(page_height), "Layer 1")
}

/// Pagine di frontespizio (titolo, copyright, saluto, pagina vuota)
/// che il manifest conta nelle pagine di stampa.
const FRONT_MATTER_PAGES: u32 = 4;

fn front_matter_text_font_size(line: &str, base: f32) -> f32 {
    let chars = line.chars().count().max(1) as f32;
    (base * (24.0 / (chars / 4.0)).clamp(0.45, 1.0)).max(9.0)
}

fn wrap_front_matter(text: &str, max_chars: usize) -> Vec<String> {
    let cleaned = text.trim();
    if cleaned.is_empty() {
        return Vec::new();
    }
    let mut lines = Vec::new();
    for paragraph in cleaned.split('\n') {
        let mut current = String::new();
        for word in paragraph.split_whitespace() {
            if current.is_empty() {
                current.push_str(word);
            } else if current.chars().count() + 1 + word.chars().count() <= max_chars {
                current.push(' ');
                current.push_str(word);
            } else {
                lines.push(current);
                current = word.to_string();
            }
        }
        if !current.is_empty() {
            lines.push(current);
        }
    }
    lines
}

fn draw_centered_line(
    layer: &PdfLayerReference,
    font: &IndirectFontRef,
    page_width: f32,
    baseline: f32,
    line: &str,
    font_size: f32,
) {
    let chars = line.chars().count().max(1) as f32;
    let approx_width = chars * font_size * 0.5 / 2.8346456;
    let x = ((page_width - approx_width) / 2.0).max(6.0);
    layer.use_text(line, font_size, Mm(x), Mm(baseline), font);
}

fn draw_front_matter_page(
    layer: &PdfLayerReference,
    font: &IndirectFontRef,
    page_width: f32,
    page_height: f32,
    metadata: &ManifestMetadata,
    index: u32,
) {
    let text_color = Color::Rgb(Rgb::new(0.11, 0.10, 0.09, None));
    let accent = Color::Rgb(Rgb::new(0.42, 0.26, 0.18, None));
    layer.set_fill_color(text_color.clone());

    match index {
        0 => {
            let mut baseline = page_height * 0.72;
            for line in wrap_front_matter(&metadata.subtitle, 46) {
                layer.set_fill_color(accent.clone());
                draw_centered_line(layer, font, page_width, baseline, &line, 12.0);
                layer.set_fill_color(text_color.clone());
                baseline -= 9.0;
            }
            baseline -= 12.0;
            let title_lines = wrap_front_matter(&metadata.display_title(), 22);
            for line in title_lines {
                layer.set_fill_color(accent.clone());
                let size = front_matter_text_font_size(&line, 30.0);
                draw_centered_line(layer, font, page_width, baseline, &line, size);
                layer.set_fill_color(text_color.clone());
                baseline -= size * 1.35 / 2.8346456 + 6.0;
                if baseline < 20.0 {
                    break;
                }
            }
        }
        1 => {
            let volume = metadata.volume_number.max(1);
            let lines = vec![
                format!("Volume {}", volume),
                metadata.author.trim().to_string(),
                "Prima edizione".to_string(),
            ];
            let mut baseline = page_height * 0.60;
            for line in lines {
                if line.is_empty() {
                    continue;
                }
                let size = front_matter_text_font_size(&line, 12.0);
                draw_centered_line(layer, font, page_width, baseline, &line, size);
                baseline -= size * 1.5 / 2.8346456 + 4.0;
            }
        }
        2 => {
            let series = metadata.series_name.trim();
            if !series.is_empty() {
                draw_centered_line(layer, font, page_width, page_height * 0.5, series, 14.0);
            }
        }
        _ => {}
    }
}

fn main() -> Result<()> {
    let args = Args::parse();

    let dialogue_map = if args.manifest.is_some() {
        if args.dialogues.is_some() {
            eprintln!("Nota: con --manifest il file --dialogues viene ignorato.");
        }
        HashMap::new()
    } else {
        load_dialogues(args.dialogues.clone())?
    };

    let (spec, metadata, jobs) = match &args.manifest {
        Some(path) => {
            let (spec, metadata, jobs) = jobs_from_manifest(&args.input_dir, path)?;
            (spec, metadata, jobs)
        }
        None => {
            let files = images_from_dir(&args.input_dir)?;
            anyhow::ensure!(
                !files.is_empty(),
                "Nessuna immagine trovata in {:?}",
                args.input_dir
            );
            let jobs = files
                .into_iter()
                .map(|path| {
                    let label = path
                        .file_name()
                        .and_then(|s| s.to_str())
                        .unwrap_or("tavola")
                        .to_string();
                    PageJob {
                        path,
                        label,
                        page: ManifestPage::default(),
                    }
                })
                .collect();
            let spec = ManifestSpec {
                page_width_mm: PAGE_WIDTH_MM,
                page_height_mm: PAGE_HEIGHT_MM,
                dpi: DPI,
                min_print_pages: Some(args.min_pages),
            };
            (spec, None, jobs)
        }
    };

    let page_width = spec.page_width_mm;
    let page_height = spec.page_height_mm;
    validate_page_spec(page_width, page_height, spec.dpi)?;
    require_embedded_font(args.manifest.is_some(), &args.font)?;
    let min_pages = spec
        .min_print_pages
        .unwrap_or(args.min_pages)
        .max(args.min_pages);

    let (doc, first_page, first_layer) = PdfDocument::new(
        "writeAbook - KDP Print Ready",
        Mm(page_width),
        Mm(page_height),
        "Layer 1",
    );

    let font = match &args.font {
        Some(path) => {
            let handle =
                File::open(path).with_context(|| format!("Font non leggibile: {:?}", path))?;
            let font = doc.add_external_font(handle)?;
            println!("Font incorporato: {:?}", path);
            font
        }
        None => {
            eprintln!(
                "ATTENZIONE: nessun --font indicato, il PDF usa Helvetica non incorporato. \
                 Per la stampa KDP definitiva passa un file TTF con --font."
            );
            doc.add_builtin_font(BuiltinFont::HelveticaBold)?
        }
    };

    let mut print_pages: u32 = 0;
    let mut first_page_used = false;

    if let Some(metadata) = &metadata {
        for index in 0..FRONT_MATTER_PAGES {
            let (page, layer) = if first_page_used {
                add_page(&doc, page_width, page_height)
            } else {
                first_page_used = true;
                (first_page, first_layer)
            };
            let current_layer = doc.get_page(page).get_layer(layer);
            draw_front_matter_page(
                &current_layer,
                &font,
                page_width,
                page_height,
                metadata,
                index,
            );
            print_pages += 1;
        }
    }

    for (idx, job) in jobs.iter().enumerate() {
        let (page, layer) = if first_page_used || idx > 0 {
            add_page(&doc, page_width, page_height)
        } else {
            (first_page, first_layer)
        };

        let current_layer = doc.get_page(page).get_layer(layer);
        let img = ::image::open(&job.path)
            .with_context(|| format!("Impossibile aprire {:?}", job.path))?;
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
                dpi: Some(spec.dpi.max(72.0)),
                ..Default::default()
            },
        );

        if args.mode == Mode::Comic {
            if !job.page.balloons.is_empty()
                || !job.page.captions.is_empty()
                || !job.page.sfx.is_empty()
            {
                fill_page(&current_layer, &font, page_width, page_height, &job.page).with_context(
                    || format!("Impossibile impaginare i testi di {:?}", job.label),
                )?;
            } else if let Some(text) = dialogue_map.get(&job.label) {
                // Percorso storico senza manifest: stessa andata a capo dei
                // palloncini, così una didascalia lunga non esce dal bordo.
                current_layer.set_fill_color(Color::Rgb(Rgb::new(1.0, 1.0, 1.0, None)));
                let max_chars = (((page_width - 32.0) / 2.9).floor() as usize).max(12);
                let lines = wrap_text(text, max_chars);
                anyhow::ensure!(
                    legacy_caption_fits(lines.len()),
                    "Didascalia storica troppo lunga per la banda in fondo pagina ({} righe, massimo 4): accorciala",
                    lines.len()
                );
                let mut baseline = 18.0f32;
                for line in lines {
                    current_layer.use_text(&line, 13.0, Mm(16.0), Mm(baseline), &font);
                    baseline -= 4.6;
                }
            }
        }

        if args.mode == Mode::Coloring {
            add_page(&doc, page_width, page_height);
            print_pages += 1;
        }

        print_pages += 1;
    }

    while print_pages < min_pages || !print_pages.is_multiple_of(2) {
        add_page(&doc, page_width, page_height);
        print_pages += 1;
    }

    let out_file = File::create(&args.output)?;
    doc.save(&mut BufWriter::new(out_file))?;
    println!(
        "PDF KDP generato: {:?} ({} tavole, {} pagine di stampa, minimo {})",
        args.output,
        jobs.len(),
        print_pages,
        min_pages
    );
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wrap_text_breaks_long_lines_on_words() {
        let lines = wrap_text("uno due tre quattro cinque sei", 9);
        assert_eq!(lines, vec!["uno due", "tre", "quattro", "cinque", "sei"]);
    }

    #[test]
    fn wrap_text_keeps_paragraph_breaks() {
        let lines = wrap_text("prima riga\nseconda riga", 40);
        assert_eq!(lines, vec!["prima riga", "seconda riga"]);
    }

    #[test]
    fn wrap_text_returns_one_empty_line_for_empty_text() {
        assert_eq!(wrap_text("", 10), vec![String::new()]);
    }

    #[test]
    fn wrap_front_matter_ignores_empty_text() {
        assert!(wrap_front_matter("   ", 30).is_empty());
        assert_eq!(wrap_front_matter("ciao", 30), vec!["ciao"]);
    }

    #[test]
    fn front_matter_title_falls_back_to_fumetto() {
        let meta = ManifestMetadata {
            title: "   ".into(),
            ..Default::default()
        };
        assert_eq!(meta.display_title(), "Fumetto");
    }

    #[test]
    fn front_matter_keeps_explicit_title() {
        let meta = ManifestMetadata {
            title: "Last Dive".into(),
            ..Default::default()
        };
        assert_eq!(meta.display_title(), "Last Dive");
    }

    #[test]
    fn front_matter_count_stays_at_four_pages() {
        assert_eq!(FRONT_MATTER_PAGES, 4);
    }

    #[test]
    fn clamp_unit_keeps_values_inside_the_page() {
        assert_eq!(clamp_unit(-2.0), 0.0);
        assert_eq!(clamp_unit(0.25), 0.25);
        assert_eq!(clamp_unit(9.0), 1.0);
        assert_eq!(clamp_unit(f32::NAN), 0.5);
    }

    #[test]
    fn caption_bands_stack_on_the_same_side() {
        let page_height = 234.95;
        let band_height = 15.0;
        let first_alto = caption_band_bottom(false, page_height, band_height, 0.0);
        assert_eq!(first_alto, page_height - 4.0 - band_height);
        let second_alto = caption_band_bottom(false, page_height, band_height, band_height + 2.0);
        assert_eq!(second_alto, first_alto - band_height - 2.0);
        let first_basso = caption_band_bottom(true, page_height, band_height, 0.0);
        assert_eq!(first_basso, 4.0);
        let second_basso = caption_band_bottom(true, page_height, band_height, band_height + 2.0);
        assert_eq!(second_basso, 4.0 + band_height + 2.0);
    }

    #[test]
    fn manifest_requires_embedded_font_legacy_does_not() {
        assert!(require_embedded_font(true, &None).is_err());
        assert!(require_embedded_font(true, &Some(PathBuf::from("font.ttf"))).is_ok());
        assert!(require_embedded_font(false, &None).is_ok());
    }

    #[test]
    fn page_spec_validation_rejects_absurd_values() {
        assert!(validate_page_spec(155.575, 234.95, 300.0).is_ok());
        assert!(validate_page_spec(0.0, 234.95, 300.0).is_err());
        assert!(validate_page_spec(155.575, 234.95, 10.0).is_err());
        assert!(validate_page_spec(f32::NAN, 234.95, 300.0).is_err());
    }

    #[test]
    fn balloon_overflow_detection_catches_long_text() {
        assert!(balloon_text_overflows(10, 20.0));
        assert!(balloon_text_overflows(5, 20.0));
        assert!(!balloon_text_overflows(2, 20.0));
        assert!(!balloon_text_overflows(4, 20.0));
    }

    #[test]
    fn legacy_caption_fit_limit_is_four_lines() {
        assert!(legacy_caption_fits(1));
        assert!(legacy_caption_fits(4));
        assert!(!legacy_caption_fits(5));
    }
}
