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
}

export function generateBookCoverPngDataUrl(params: BookCoverCanvasParams): string | null {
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

  ctx.strokeStyle = theme.accentHex;
  ctx.globalAlpha = 0.48;
  ctx.lineWidth = 5;
  ctx.strokeRect(92, 92, width - 184, height - 184);
  ctx.globalAlpha = 0.24;
  ctx.lineWidth = 2;
  ctx.strokeRect(114, 114, width - 228, height - 228);
  ctx.globalAlpha = 1;

  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(0, 0, 52, height);

  ctx.fillStyle = theme.accentHex;
  ctx.textAlign = 'center';
  ctx.font = '600 50px Georgia, serif';
  ctx.fillText((params.authorName.trim() || 'Autore').toUpperCase(), width / 2, 290);

  ctx.strokeStyle = theme.accentHex;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 120, 355);
  ctx.lineTo(width / 2 + 120, 355);
  ctx.stroke();

  drawCanvasEmblem(ctx, params.coverMotif, width / 2, 540, theme.accentHex);

  ctx.fillStyle = theme.textHex;
  ctx.font = '700 118px Georgia, serif';
  const titleLines = wrapCanvasText(
    ctx,
    params.title.trim() || 'Nuovo Libro',
    width - 320
  ).slice(0, 5);
  let cursorY = params.coverMotif === 'nessuno' ? 760 : 860;
  for (const line of titleLines) {
    ctx.fillText(line, width / 2, cursorY);
    cursorY += 146;
  }

  if (params.subtitle.trim()) {
    ctx.fillStyle = theme.subtitleHex;
    ctx.font = '400 54px Georgia, serif';
    const subLines = wrapCanvasText(ctx, params.subtitle, width - 340).slice(0, 4);
    cursorY += 56;
    for (const line of subLines) {
      ctx.fillText(line, width / 2, cursorY);
      cursorY += 74;
    }
  }

  if (params.tagline.trim()) {
    ctx.fillStyle = theme.accentHex;
    ctx.font = 'italic 44px Georgia, serif';
    const tagLines = wrapCanvasText(
      ctx,
      `“${params.tagline.trim()}”`,
      width - 360
    ).slice(0, 3);
    let tagY = height - 380;
    for (const line of tagLines) {
      ctx.fillText(line, width / 2, tagY);
      tagY += 64;
    }
  }

  ctx.fillStyle = theme.subtitleHex;
  ctx.font = '600 34px Georgia, serif';
  ctx.fillText('EDIZIONE D’AUTORE', width / 2, height - 165);

  return canvas.toDataURL('image/png');
}

export function generateBookCoverPngBase64(params: BookCoverCanvasParams): string | null {
  const dataUrl = generateBookCoverPngDataUrl(params);
  if (!dataUrl) return null;
  const commaIdx = dataUrl.indexOf(',');
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
}
