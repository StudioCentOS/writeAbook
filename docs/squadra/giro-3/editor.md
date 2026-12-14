---
modello: auto
tipo: file
file:
  - components/ComicPageEditor.tsx
---
GOAL: build the comic page editor: the page image with draggable balloons, captions and sound effects, plus the text fields under it.

CONTEXT
This is a Next.js 15 client component written in TypeScript with Tailwind and lucide-react. `lib/comicModel.ts` exports the type `ComicPage` (`{ id, bookId, ownerId, chapterId, order, title, imageAssetId, imageWidthPx, imageHeightPx, imageSha256, status, balloons, captions, sfx, createdAt, updatedAt }`), `ComicBalloon` (`{ id, speaker, text, x, y, width, height, style, tail }`, where `x` and `y` are the balloon CENTER in 0..1 page space), `ComicCaption` (`{ id, text, position: 'alto' | 'basso' }`), `ComicSfx` (`{ id, text, x, y, rotation }`), `ComicPageStatus`, the label maps `COMIC_PAGE_STATUS_LABELS` and `createComicId(prefix)`. `lib/comicLayout.ts` exports `rectToPercentStyle`, `clampRect`, `moveRect`, `resizeRect`, `pointerToNormalized`, `defaultBalloonRect`, `getImageAspectRatio` and the type `ComicLayoutRect`. The parent already handles the image file upload and gives you the image URL. Do not add dependencies, do not touch other files, do not use drag-and-drop libraries.

STEPS
1. Create `components/ComicPageEditor.tsx` starting with `'use client';` and these imports:

```tsx
import React, { useRef, useState } from 'react';
import { ImagePlus, MessageSquare, Plus, Trash2, Type, Zap } from 'lucide-react';
import {
  COMIC_MAX_BALLOONS_PER_PAGE,
  COMIC_MAX_CAPTIONS_PER_PAGE,
  COMIC_MAX_SFX_PER_PAGE,
  COMIC_PAGE_STATUS_LABELS,
  createComicId,
  type ComicBalloon,
  type ComicCaption,
  type ComicPage,
  type ComicPageStatus,
  type ComicSfx,
} from '@/lib/comicModel';
import {
  defaultBalloonRect,
  getImageAspectRatio,
  moveRect,
  rectToPercentStyle,
  resizeRect,
  type ComicLayoutRect,
} from '@/lib/comicLayout';
```

2. Export this props interface:

```tsx
export interface ComicPageEditorProps {
  page: ComicPage;
  imageUrl: string | null;
  disabled?: boolean;
  onChange: (next: ComicPage) => void;
  onUploadImage: (file: File) => Promise<void>;
  onRemoveImage: () => void;
}
```

3. Implement a default export `ComicPageEditor` that keeps local UI state only: `selectedBalloonId: string | null`, `uploading: boolean`, `uploadError: string | null` and `drag` state typed as `{ kind: 'move'; id: string; startX: number; startY: number; rect: ComicLayoutRect } | { kind: 'resize'; id: string; startX: number; startY: number; rect: ComicLayoutRect } | null`.

4. The component must render, in this order:
   a. A header row with the page title input (`aria-label="Titolo della tavola"`, value `page.title`, placeholder `Tavola ${page.order}`), a status `select` built from `COMIC_PAGE_STATUS_LABELS` keys, and a small text `Tavola ${page.order}`.
   b. A `div` with `role="group"` and `aria-label="Anteprima della tavola"`, `className="relative w-full overflow-hidden rounded-xl border border-[#E2DACB] bg-[#FAF8F3]"`, and `style={{ aspectRatio: String(getImageAspectRatio(page.imageWidthPx, page.imageHeightPx)) }}`. Inside it:
      - the image `img` with `src={imageUrl}`, `alt={'Tavola ' + page.order}`, `className="h-full w-full object-contain select-none"`, `draggable={false}`, rendered only when `imageUrl` is not null;
      - a file input with `id={'comic-image-' + page.id}`, `accept="image/png,image/jpeg,image/webp"`, hidden with `className="sr-only"`, disabled when `disabled || uploading`, `onChange` that takes `event.target.files?.[0]`, calls `await onUploadImage(file)` inside try/catch/finally and sets `uploadError` on failure, then resets `event.target.value = ''`;
      - when `imageUrl` is null, a centered `label` for that input with `ImagePlus` icon and the text `Carica la tavola (PNG, JPG o WebP)`;
      - one absolutely positioned `div` per balloon, keyed by `balloon.id`, with `data-balloon-id={balloon.id}`, `onPointerDown` selecting it, `onPointerMove` and `onPointerUp` wired to the drag handlers, `onPointerCancel` clearing the drag, `style` from `rectToPercentStyle({ x: balloon.x - balloon.width / 2, y: balloon.y - balloon.height / 2, width: balloon.width, height: balloon.height })` plus `position: 'absolute'`, `touchAction: 'none'`, and `cursor: 'grab'`. Give selected balloons `outline outline-2 outline-[#2B4C7E]`, rounded corners, `bg-white/85`, `text-[10px] leading-tight text-[#292524]`, `p-1`, `overflow-hidden`, `pointer-events-auto` and render the balloon text with `line-clamp-3`. Inside the selected balloon add a `span` with `role="button"` `aria-label="Ridimensiona balloon"` `className="absolute -bottom-2 -right-2 h-4 w-4 cursor-nwse-resize rounded-full border border-white bg-[#2B4C7E]"` and `onPointerDown` starting a resize drag;
      - one absolutely positioned caption band per caption, keyed by `caption.id`, at the top or the bottom of the page (`position === 'alto' ? 'top-0' : 'bottom-0'`), full width, `bg-[#FCFBF7]/95`, `px-3 py-2`, `text-[11px] leading-snug`, and render `caption.text`;
      - one absolutely positioned sfx label per effect, keyed by `effect.id`, at `left` and `top` percentages from `effect.x` and `effect.y`, `transform: 'translate(-50%, -50%) rotate(' + effect.rotation + 'deg)'`, `font-black uppercase`, `text-[#B3452A]`, and render `effect.text`.
   c. When `uploadError` is not null, a `p` with `role="alert"` and the error text.
   d. A toolbar row with three buttons that follow the existing style of the app (`rounded-xl border border-[#E2DACB] px-3 py-2 text-sm font-semibold`): `Aggiungi balloon`, `Aggiungi didascalia`, `Aggiungi effetto`. Disable each when the matching array reached its max (`COMIC_MAX_BALLOONS_PER_PAGE`, `COMIC_MAX_CAPTIONS_PER_PAGE`, `COMIC_MAX_SFX_PER_PAGE`) or when `disabled`.
   e. The balloon list: for each balloon a `fieldset` with a `legend` `Balloon ${index + 1}`, a speaker input (`aria-label={'Chi parla nel balloon ' + (index + 1)}`, maxLength 80), a textarea (`rows={3}`, maxLength 600, placeholder `Che cosa dice?`), a style select with options `parlato`, `pensiero`, `urlo`, `didascalia`, a tail select with options `nessuna`, `sinistra`, `destra`, `basso`, and a delete button with `aria-label={'Elimina balloon ' + (index + 1)}`.
   f. The caption list: for each caption a `fieldset` with a textarea (`rows={2}`, maxLength 300), a position select with options `alto` and `basso`, and a delete button with `aria-label={'Elimina didascalia ' + (index + 1)}`.
   g. The sfx list: for each effect a text input (maxLength 80), a rotation input `type="number"` `min={-45}` `max={45}`, and a delete button with `aria-label={'Elimina effetto ' + (index + 1)}`.
   h. When `page.balloons.length + page.captions.length + page.sfx.length === 0`, a hint paragraph: `Aggiungi un balloon, una didascalia o un effetto sonoro.`

5. Implement these handlers inside the component:
   - `update(patch: Partial<ComicPage>)` calls `onChange({ ...page, ...patch, updatedAt: new Date().toISOString() })`.
   - `updateBalloon(id, patch: Partial<ComicBalloon>)` maps `page.balloons`.
   - `updateCaption(id, patch: Partial<ComicCaption>)` maps `page.captions`.
   - `updateSfx(id, patch: Partial<ComicSfx>)` maps `page.sfx`.
   - `removeBalloon(id)`, `removeCaption(id)`, `removeSfx(id)` filter the arrays and clear `selectedBalloonId` when needed.
   - `addBalloon()` appends `{ id: createComicId('balloon'), speaker: '', text: 'Testo', ...defaultBalloonRect(page.balloons.length, page.balloons.length + 1), style: 'parlato', tail: 'basso' }` and selects the new balloon.
   - `addCaption()` appends `{ id: createComicId('caption'), text: 'Didascalia', position: 'alto' }`.
   - `addSfx()` appends `{ id: createComicId('sfx'), text: 'BOOM', x: 0.5, y: 0.5, rotation: -8 }`.
   - `handlePointerMove(event: React.PointerEvent<HTMLDivElement>)` returns immediately when `drag` is null. Compute `dx = (event.clientX - drag.startX) / containerWidth` and `dy = (event.clientY - drag.startY) / containerHeight`, where the container is read from `event.currentTarget.closest('[aria-label="Anteprima della tavola"]')?.getBoundingClientRect()`. For a move drag compute `next = moveRect(drag.rect, dx, dy)` and call `updateBalloon(drag.id, { x: next.x + next.width / 2, y: next.y + next.height / 2 })`. For a resize drag compute `next = resizeRect(drag.rect, dx, dy)` and call `updateBalloon(drag.id, { width: next.width, height: next.height, x: next.x + next.width / 2, y: next.y + next.height / 2 })`.
   - `handlePointerUp()` sets `drag` to null.
   - The move pointer-down handler stores `{ kind: 'move', id, startX: event.clientX, startY: event.clientY, rect: { x: balloon.x - balloon.width / 2, y: balloon.y - balloon.height / 2, width: balloon.width, height: balloon.height } }`, selects the balloon, calls `event.currentTarget.setPointerCapture(event.pointerId)` and prevents the default.
   - The resize pointer-down handler stores `{ kind: 'resize', ... }` with the same rect and calls `event.stopPropagation()` before the same capture logic.
   - All text inputs and selects call `disabled={disabled}`.

6. Keep the markup accessible: every input and select has a label or an `aria-label`, buttons have `type="button"`, the delete buttons use `Trash2`, the toolbar icons use `Plus` with the matching icon (`MessageSquare` for balloons, `Type` for captions, `Zap` for effects).

7. Do nothing else.

CHECK
- `components/ComicPageEditor.tsx` exists, has `'use client'`, and exports the props interface and the default component.
- Balloons can be moved and resized with pointer events inside the page image; captions and sfx are drawn on the page and edited in lists.
- No dependency was added and no other file was touched.
