export interface ComicLayoutRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ComicLayoutPoint {
  x: number;
  y: number;
}

export const COMIC_MIN_BALLOON_WIDTH = 0.08;
export const COMIC_MIN_BALLOON_HEIGHT = 0.05;

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function clampRect(
  rect: ComicLayoutRect,
  minWidth = COMIC_MIN_BALLOON_WIDTH,
  minHeight = COMIC_MIN_BALLOON_HEIGHT
): ComicLayoutRect {
  const width = clamp(rect.width, minWidth, 1);
  const height = clamp(rect.height, minHeight, 1);
  return {
    x: clamp(rect.x, 0, 1 - width),
    y: clamp(rect.y, 0, 1 - height),
    width,
    height,
  };
}

export function moveRect(
  rect: ComicLayoutRect,
  dx: number,
  dy: number
): ComicLayoutRect {
  return clampRect({
    x: rect.x + (Number.isFinite(dx) ? dx : 0),
    y: rect.y + (Number.isFinite(dy) ? dy : 0),
    width: rect.width,
    height: rect.height,
  });
}

export function resizeRect(
  rect: ComicLayoutRect,
  widthDelta: number,
  heightDelta: number
): ComicLayoutRect {
  const base = clampRect(rect);
  const maxWidth = 1 - base.x;
  const maxHeight = 1 - base.y;
  return clampRect({
    x: base.x,
    y: base.y,
    width: Math.min(maxWidth, Math.max(COMIC_MIN_BALLOON_WIDTH, base.width + (Number.isFinite(widthDelta) ? widthDelta : 0))),
    height: Math.min(maxHeight, Math.max(COMIC_MIN_BALLOON_HEIGHT, base.height + (Number.isFinite(heightDelta) ? heightDelta : 0))),
  });
}

export function rectFromCenter(
  centerX: number,
  centerY: number,
  width: number,
  height: number
): ComicLayoutRect {
  return clampRect({
    x: centerX - width / 2,
    y: centerY - height / 2,
    width,
    height,
  });
}

export function getRectCenter(rect: ComicLayoutRect): ComicLayoutPoint {
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

export function containsPoint(rect: ComicLayoutRect, point: ComicLayoutPoint): boolean {
  return (
    point.x >= rect.x &&
    point.x <= rect.x + rect.width &&
    point.y >= rect.y &&
    point.y <= rect.y + rect.height
  );
}

export function rectToPercentStyle(rect: ComicLayoutRect): {
  left: string;
  top: string;
  width: string;
  height: string;
} {
  const safe = clampRect(rect);
  return {
    left: (safe.x * 100).toFixed(3) + '%',
    top: (safe.y * 100).toFixed(3) + '%',
    width: (safe.width * 100).toFixed(3) + '%',
    height: (safe.height * 100).toFixed(3) + '%',
  };
}

export function getImageAspectRatio(
  widthPx: number,
  heightPx: number,
  fallback = 1838 / 2775
): number {
  if (!(widthPx > 0) || !(heightPx > 0)) return fallback;
  return widthPx / heightPx;
}

export function pointerToNormalized(
  clientX: number,
  clientY: number,
  bounds: { left: number; top: number; width: number; height: number }
): ComicLayoutPoint {
  if (!(bounds.width > 0) || !(bounds.height > 0)) {
    return { x: 0.5, y: 0.5 };
  }
  return {
    x: clamp((clientX - bounds.left) / bounds.width, 0, 1),
    y: clamp((clientY - bounds.top) / bounds.height, 0, 1),
  };
}

export function snapToGrid(value: number, step: number): number {
  if (!(step > 0)) return clamp(value, 0, 1);
  return clamp(Math.round(value / step) * step, 0, 1);
}

export function defaultBalloonRect(
  index: number,
  total: number
): ComicLayoutRect {
  const slots = Math.max(1, Math.min(total, 6));
  const slot = Math.max(0, Math.min(index, slots - 1));
  const width = 0.34;
  const height = 0.14;
  const top = 0.08 + slot * (0.8 / slots);
  return clampRect({
    x: 0.5 - width / 2,
    y: top,
    width,
    height,
  });
}
