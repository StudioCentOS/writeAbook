import {
  COVER_THEME_META,
  type CoverMotif,
  type CoverTheme,
} from './editorial';

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let currentLine = words[0];
  for (let i = 1; i < words.length; i++) {
    const testLine = `${currentLine} ${words[i]}`;
    if (ctx.measureText(testLine).width <= maxWidth) {
      currentLine = testLine;
    } else {
      lines.push(currentLine);
      currentLine = words[i];
    }
  }
  lines.push(currentLine);
  return lines;
}

function drawCanvasEmblem(
  ctx: CanvasRenderingContext2D,
  motif: CoverMotif,
  cx: number,
  cy: number,
  accentHex: string
) {
  if (motif === 'nessuno') return;
  ctx.save();
  ctx.strokeStyle = accentHex;
  ctx.fillStyle = accentHex;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.globalAlpha = 0.28;
  ctx.beginPath();
  ctx.arc(cx, cy, 86, 0, Math.PI * 2);
  ctx.stroke();

  ctx.globalAlpha = 0.85;
  if (motif === 'onde') {
    for (let row = -1; row <= 1; row++) {
      const y = cy + row * 22;
      ctx.beginPath();
      ctx.moveTo(cx - 52, y);
      ctx.quadraticCurveTo(cx - 26, y - 16, cx, y);
      ctx.quadraticCurveTo(cx + 26, y + 16, cx + 52, y);
      ctx.stroke();
    }
  } else if (motif === 'bussola') {
    ctx.beginPath();
    ctx.arc(cx, cy, 52, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy - 42);
    ctx.lineTo(cx + 14, cy);
    ctx.lineTo(cx, cy + 42);
    ctx.lineTo(cx - 14, cy);
    ctx.closePath();
    ctx.stroke();
  } else if (motif === 'casa') {
    ctx.beginPath();
    ctx.moveTo(cx - 46, cy);
    ctx.lineTo(cx, cy - 42);
    ctx.lineTo(cx + 46, cy);
    ctx.stroke();
    ctx.strokeRect(cx - 34, cy, 68, 44);
  } else if (motif === 'ulivo') {
    ctx.beginPath();
    ctx.moveTo(cx - 38, cy + 36);
    ctx.quadraticCurveTo(cx, cy, cx + 38, cy - 36);
    ctx.stroke();
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.ellipse(cx + i * 20 - 12, cy - i * 18 - 10, 14, 7, -0.6, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    ctx.beginPath();
    ctx.moveTo(cx - 30, cy + 36);
    ctx.quadraticCurveTo(cx - 10, cy - 26, cx + 36, cy - 40);
    ctx.quadraticCurveTo(cx + 22, cy + 10, cx - 30, cy + 36);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 30, cy + 36);
    ctx.lineTo(cx + 8, cy - 6);
    ctx.stroke();
  }
  ctx.restore();
}

export interface BookCoverCanvasParams {
  authorName: string;
  title: string;
  subtitle: string;
  tagline: string;
  coverTheme: CoverTheme;
  coverMotif: CoverMotif;
  artworkDataUrl?: string | null;
}

function loadCanvasImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Impossibile caricare l’illustrazione di copertina.'));
    img.src = src;
  });
}

function renderCoverCompositionToCanvas(
  params: BookCoverCanvasParams,
  loadedArtwork?: HTMLImageElement | null
): string | null {
  if (typeof document === 'undefined') return null;
  const theme = COVER_THEME_META[params.coverTheme] ?? COVER_THEME_META.lapis;
  const width = 1600;
  const height = 2400;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = theme.bgHex;
  ctx.fillRect(0, 0, width, height);

  if (loadedArtwork && loadedArtwork.width > 0 && loadedArtwork.height > 0) {
    const scale = Math.max(width / loadedArtwork.width, height / loadedArtwork.height);
    const drawW = loadedArtwork.width * scale;
    const drawH = loadedArtwork.height * scale;
    const dx = (width - drawW) / 2;
    const dy = (height - drawH) / 2;
    ctx.drawImage(loadedArtwork, dx, dy, drawW, drawH);

    // Calibrated top & bottom scrim so serif title/author typography holds strong contrast over artwork
    const topScrim = ctx.createLinearGradient(0, 0, 0, height * 0.54);
    topScrim.addColorStop(0, params.coverTheme === 'avorio' ? 'rgba(246,241,230,0.88)' : 'rgba(12,18,32,0.78)');
    topScrim.addColorStop(0.6, params.coverTheme === 'avorio' ? 'rgba(246,241,230,0.68)' : 'rgba(12,18,32,0.52)');
    topScrim.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = topScrim;
    ctx.fillRect(0, 0, width, height * 0.54);

    const bottomScrim = ctx.createLinearGradient(0, height * 0.72, 0, height);
    bottomScrim.addColorStop(0, 'rgba(0,0,0,0)');
    bottomScrim.addColorStop(1, params.coverTheme === 'avorio' ? 'rgba(246,241,230,0.88)' : 'rgba(10,14,24,0.82)');
    ctx.fillStyle = bottomScrim;
    ctx.fillRect(0, height * 0.72, width, height * 0.28);
  } else {
    const grad = ctx.createRadialGradient(
      width / 2,
      height * 0.42,
      120,
      width / 2,
      height * 0.45,
      width * 0.85
    );
    grad.addColorStop(0, 'rgba(255,255,255,0.08)');
    grad.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.strokeStyle = theme.accentHex;
  ctx.globalAlpha = 0.52;
  ctx.lineWidth = 4;
  ctx.strokeRect(86, 86, width - 172, height - 172);
  ctx.globalAlpha = 0.24;
  ctx.lineWidth = 2;
  ctx.strokeRect(108, 108, width - 216, height - 216);
  ctx.globalAlpha = 1;

  // Spine fold subtle shadow along left binding edge
  const spineGrad = ctx.createLinearGradient(0, 0, 56, 0);
  spineGrad.addColorStop(0, 'rgba(0,0,0,0.28)');
  spineGrad.addColorStop(0.55, 'rgba(0,0,0,0.08)');
  spineGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = spineGrad;
  ctx.fillRect(0, 0, 56, height);

  ctx.fillStyle = theme.accentHex;
  ctx.textAlign = 'center';
  ctx.font = '600 46px Georgia, serif';
  ctx.fillText((params.authorName.trim() || 'Autore').toUpperCase(), width / 2, 238);

  ctx.strokeStyle = theme.accentHex;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 110, 290);
  ctx.lineTo(width / 2 + 110, 290);
  ctx.stroke();

  if (!loadedArtwork) {
    drawCanvasEmblem(ctx, params.coverMotif, width / 2, 480, theme.accentHex);
  }

  ctx.save();
  if (loadedArtwork && params.coverTheme !== 'avorio') {
    ctx.shadowColor = 'rgba(0,0,0,0.42)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 4;
  }
  ctx.fillStyle = theme.textHex;
  ctx.font = '700 112px Georgia, serif';
  const titleLines = wrapCanvasText(
    ctx,
    params.title.trim() || 'Nuovo Libro',
    width - 310
  ).slice(0, 5);
  let cursorY = loadedArtwork ? 460 : params.coverMotif === 'nessuno' ? 740 : 840;
  for (const line of titleLines) {
    ctx.fillText(line, width / 2, cursorY);
    cursorY += 136;
  }
  ctx.restore();

  if (params.subtitle.trim()) {
    ctx.fillStyle = theme.subtitleHex;
    ctx.font = '400 50px Georgia, serif';
    const subLines = wrapCanvasText(ctx, params.subtitle, width - 340).slice(0, 4);
    cursorY += 38;
    for (const line of subLines) {
      ctx.fillText(line, width / 2, cursorY);
      cursorY += 68;
    }
  }

  if (params.tagline.trim()) {
    ctx.fillStyle = theme.accentHex;
    ctx.font = 'italic 42px Georgia, serif';
    const tagLines = wrapCanvasText(
      ctx,
      `“${params.tagline.trim()}”`,
      width - 340
    ).slice(0, 3);
    let tagY = height - 340;
    for (const line of tagLines) {
      ctx.fillText(line, width / 2, tagY);
      tagY += 60;
    }
  }

  ctx.fillStyle = theme.subtitleHex;
  ctx.font = '600 32px Georgia, serif';
  ctx.fillText('EDIZIONE D’AUTORE', width / 2, height - 150);

  return canvas.toDataURL('image/png');
}

export function generateBookCoverPngDataUrl(params: BookCoverCanvasParams): string | null {
  return renderCoverCompositionToCanvas(params, null);
}

export function generateBookCoverPngBase64(params: BookCoverCanvasParams): string | null {
  const dataUrl = generateBookCoverPngDataUrl(params);
  if (!dataUrl) return null;
  const commaIdx = dataUrl.indexOf(',');
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
}

export async function renderHighResBookCoverPngDataUrl(
  params: BookCoverCanvasParams
): Promise<string | null> {
  if (typeof document === 'undefined') return null;
  let loadedArtwork: HTMLImageElement | null = null;
  if (params.artworkDataUrl) {
    try {
      loadedArtwork = await loadCanvasImage(params.artworkDataUrl);
    } catch {
      loadedArtwork = null;
    }
  }
  return renderCoverCompositionToCanvas(params, loadedArtwork);
}

export async function renderHighResBookCoverPngBase64(
  params: BookCoverCanvasParams
): Promise<string | null> {
  const dataUrl = await renderHighResBookCoverPngDataUrl(params);
  if (!dataUrl) return null;
  const commaIdx = dataUrl.indexOf(',');
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
}
