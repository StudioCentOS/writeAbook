'use client';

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

export interface ComicPageEditorProps {
  page: ComicPage;
  imageUrl: string | null;
  disabled?: boolean;
  onChange: (next: ComicPage) => void;
  onUploadImage: (file: File) => Promise<void>;
  onRemoveImage: () => void;
}

export default function ComicPageEditor(props: ComicPageEditorProps) {
  const { page, imageUrl, disabled, onChange, onUploadImage } = props;
  const [selectedBalloonId, setSelectedBalloonId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [drag, setDrag] = useState<
    | { kind: 'move'; id: string; startX: number; startY: number; rect: ComicLayoutRect }
    | { kind: 'resize'; id: string; startX: number; startY: number; rect: ComicLayoutRect }
    | null
  >(null);

  function update(patch: Partial<ComicPage>) {
    onChange({ ...page, ...patch, updatedAt: new Date().toISOString() });
  }

  function updateBalloon(id: string, patch: Partial<ComicBalloon>) {
    update({
      balloons: page.balloons.map((balloon) =>
        balloon.id === id ? { ...balloon, ...patch } : balloon,
      ),
    });
  }

  function updateCaption(id: string, patch: Partial<ComicCaption>) {
    update({
      captions: page.captions.map((caption) =>
        caption.id === id ? { ...caption, ...patch } : caption,
      ),
    });
  }

  function updateSfx(id: string, patch: Partial<ComicSfx>) {
    update({
      sfx: page.sfx.map((effect) => (effect.id === id ? { ...effect, ...patch } : effect)),
    });
  }

  function removeBalloon(id: string) {
    if (selectedBalloonId === id) {
      setSelectedBalloonId(null);
    }
    update({ balloons: page.balloons.filter((balloon) => balloon.id !== id) });
  }

  function removeCaption(id: string) {
    update({ captions: page.captions.filter((caption) => caption.id !== id) });
  }

  function removeSfx(id: string) {
    update({ sfx: page.sfx.filter((effect) => effect.id !== id) });
  }

  function addBalloon() {
    const id = createComicId('balloon');
    const balloon: ComicBalloon = {
      id,
      speaker: '',
      text: 'Testo',
      ...defaultBalloonRect(page.balloons.length, page.balloons.length + 1),
      style: 'parlato',
      tail: 'basso',
    };
    update({ balloons: [...page.balloons, balloon] });
    setSelectedBalloonId(id);
  }

  function addCaption() {
    const caption: ComicCaption = {
      id: createComicId('caption'),
      text: 'Didascalia',
      position: 'alto',
    };
    update({ captions: [...page.captions, caption] });
  }

  function addSfx() {
    const effect: ComicSfx = {
      id: createComicId('sfx'),
      text: 'BOOM',
      x: 0.5,
      y: 0.5,
      rotation: -8,
    };
    update({ sfx: [...page.sfx, effect] });
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!drag) {
      return;
    }
    const bounds = event.currentTarget
      .closest('[aria-label="Anteprima della tavola"]')
      ?.getBoundingClientRect();
    if (!bounds) {
      return;
    }
    const dx = (event.clientX - drag.startX) / bounds.width;
    const dy = (event.clientY - drag.startY) / bounds.height;
    if (drag.kind === 'move') {
      const next = moveRect(drag.rect, dx, dy);
      updateBalloon(drag.id, { x: next.x + next.width / 2, y: next.y + next.height / 2 });
    } else {
      const next = resizeRect(drag.rect, dx, dy);
      updateBalloon(drag.id, {
        width: next.width,
        height: next.height,
        x: next.x + next.width / 2,
        y: next.y + next.height / 2,
      });
    }
  }

  function handlePointerUp() {
    setDrag(null);
  }

  // Alternativa da tastiera al trascinamento: frecce spostano, Maiusc più
  // frecce ridimensionano. Senza, i balloon sarebbero azionabili solo col mouse.
  function handleBalloonKeyDown(event: React.KeyboardEvent<HTMLDivElement>, balloon: ComicBalloon) {
    const step = event.shiftKey ? 0.05 : 0.01;
    const rect = {
      x: balloon.x - balloon.width / 2,
      y: balloon.y - balloon.height / 2,
      width: balloon.width,
      height: balloon.height,
    };
    let next: ReturnType<typeof moveRect> | null = null;
    switch (event.key) {
      case 'ArrowLeft':
        next = event.shiftKey ? resizeRect(rect, -step, 0) : moveRect(rect, -step, 0);
        break;
      case 'ArrowRight':
        next = event.shiftKey ? resizeRect(rect, step, 0) : moveRect(rect, step, 0);
        break;
      case 'ArrowUp':
        next = event.shiftKey ? resizeRect(rect, 0, -step) : moveRect(rect, 0, -step);
        break;
      case 'ArrowDown':
        next = event.shiftKey ? resizeRect(rect, 0, step) : moveRect(rect, 0, step);
        break;
      default:
        return;
    }
    event.preventDefault();
    setSelectedBalloonId(balloon.id);
    updateBalloon(balloon.id, {
      x: next.x + next.width / 2,
      y: next.y + next.height / 2,
      ...(event.shiftKey ? { width: next.width, height: next.height } : {}),
    });
  }

  function handleBalloonPointerDown(event: React.PointerEvent<HTMLDivElement>, balloon: ComicBalloon) {
    setDrag({
      kind: 'move',
      id: balloon.id,
      startX: event.clientX,
      startY: event.clientY,
      rect: {
        x: balloon.x - balloon.width / 2,
        y: balloon.y - balloon.height / 2,
        width: balloon.width,
        height: balloon.height,
      },
    });
    setSelectedBalloonId(balloon.id);
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function handleResizePointerDown(event: React.PointerEvent<HTMLSpanElement>, balloon: ComicBalloon) {
    event.stopPropagation();
    setDrag({
      kind: 'resize',
      id: balloon.id,
      startX: event.clientX,
      startY: event.clientY,
      rect: {
        x: balloon.x - balloon.width / 2,
        y: balloon.y - balloon.height / 2,
        width: balloon.width,
        height: balloon.height,
      },
    });
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    setUploading(true);
    setUploadError(null);
    try {
      await onUploadImage(file);
    } catch {
      setUploadError('Caricamento della tavola non riuscito. Riprova.');
    } finally {
      setUploading(false);
    }
    event.target.value = '';
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <input
          aria-label="Titolo della tavola"
          className="min-w-0 flex-1 rounded-xl border border-[#767066] px-3 py-2 text-sm font-semibold"
          value={page.title}
          placeholder={`Tavola ${page.order}`}
          disabled={disabled}
          onChange={(event) => update({ title: event.target.value })}
        />
        <select
          aria-label="Stato della tavola"
          className="rounded-xl border border-[#767066] px-3 py-2 text-sm font-semibold"
          value={page.status}
          disabled={disabled}
          onChange={(event) => update({ status: event.target.value as ComicPageStatus })}
        >
          {(Object.keys(COMIC_PAGE_STATUS_LABELS) as ComicPageStatus[]).map((status) => (
            <option key={status} value={status}>
              {COMIC_PAGE_STATUS_LABELS[status]}
            </option>
          ))}
        </select>
        <span className="text-xs font-semibold text-[#57534E]">{`Tavola ${page.order}`}</span>
      </div>

      <div
        role="group"
        aria-label="Anteprima della tavola"
        className="relative w-full overflow-hidden rounded-xl border border-[#767066] bg-[#FAF8F3]"
        style={{ aspectRatio: String(getImageAspectRatio(page.imageWidthPx, page.imageHeightPx)) }}
      >
        {imageUrl !== null && (
          <img
            src={imageUrl}
            alt={'Tavola ' + page.order}
            width={page.imageWidthPx > 0 ? page.imageWidthPx : undefined}
            height={page.imageHeightPx > 0 ? page.imageHeightPx : undefined}
            className="h-full w-full object-contain select-none"
            draggable={false}
          />
        )}

        <input
          id={'comic-image-' + page.id}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          disabled={disabled || uploading}
          onChange={handleFileChange}
        />

        {imageUrl === null && (
          <label
            htmlFor={'comic-image-' + page.id}
            className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-sm font-semibold text-[#57534E]"
          >
            <ImagePlus className="h-6 w-6" aria-hidden="true" />
            Carica la tavola (PNG, JPG o WebP)
          </label>
        )}

        {page.balloons.map((balloon) => (
          <div
            key={balloon.id}
            data-balloon-id={balloon.id}
            tabIndex={0}
            aria-label={`Balloon: ${balloon.text.trim().slice(0, 60) || 'senza testo'}. Frecce per spostarlo, Maiusc più frecce per ingrandirlo o rimpicciolirlo.`}
            onFocus={() => setSelectedBalloonId(balloon.id)}
            onKeyDown={(event) => handleBalloonKeyDown(event, balloon)}
            onPointerDown={(event) => handleBalloonPointerDown(event, balloon)}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={() => setDrag(null)}
            className={
              'pointer-events-auto overflow-hidden rounded-xl bg-white/85 p-1 text-[10px] leading-tight text-[#292524]' +
              (selectedBalloonId === balloon.id ? ' outline outline-2 outline-[#2B4C7E]' : '')
            }
            style={{
              ...rectToPercentStyle({
                x: balloon.x - balloon.width / 2,
                y: balloon.y - balloon.height / 2,
                width: balloon.width,
                height: balloon.height,
              }),
              position: 'absolute',
              touchAction: 'none',
              cursor: 'grab',
            }}
          >
            <p className="line-clamp-3">{balloon.text}</p>
            {selectedBalloonId === balloon.id && (
              <span
                aria-hidden="true"
                className="absolute -bottom-2 -right-2 h-4 w-4 cursor-nwse-resize rounded-full border border-white bg-[#2B4C7E]"
                onPointerDown={(event) => handleResizePointerDown(event, balloon)}
              />
            )}
          </div>
        ))}

        {page.captions.map((caption) => (
          <div
            key={caption.id}
            className={
              'absolute left-0 w-full bg-[#FCFBF7]/95 px-3 py-2 text-[11px] leading-snug ' +
              (caption.position === 'alto' ? 'top-0' : 'bottom-0')
            }
          >
            {caption.text}
          </div>
        ))}

        {page.sfx.map((effect) => (
          <div
            key={effect.id}
            className="font-black uppercase text-[#7E3A1B]"
            style={{
              position: 'absolute',
              left: (effect.x * 100) + '%',
              top: (effect.y * 100) + '%',
              transform: 'translate(-50%, -50%) rotate(' + effect.rotation + 'deg)',
            }}
          >
            {effect.text}
          </div>
        ))}
      </div>

      {uploadError !== null && (
        <p role="alert" className="text-sm font-semibold text-[#7E3A1B]">
          {uploadError}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="flex items-center gap-2 rounded-xl border border-[#767066] px-3 py-2 text-sm font-semibold"
          disabled={disabled || page.balloons.length >= COMIC_MAX_BALLOONS_PER_PAGE}
          onClick={addBalloon}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <MessageSquare className="h-4 w-4" aria-hidden="true" />
          Aggiungi balloon
        </button>
        <button
          type="button"
          className="flex items-center gap-2 rounded-xl border border-[#767066] px-3 py-2 text-sm font-semibold"
          disabled={disabled || page.captions.length >= COMIC_MAX_CAPTIONS_PER_PAGE}
          onClick={addCaption}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <Type className="h-4 w-4" aria-hidden="true" />
          Aggiungi didascalia
        </button>
        <button
          type="button"
          className="flex items-center gap-2 rounded-xl border border-[#767066] px-3 py-2 text-sm font-semibold"
          disabled={disabled || page.sfx.length >= COMIC_MAX_SFX_PER_PAGE}
          onClick={addSfx}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <Zap className="h-4 w-4" aria-hidden="true" />
          Aggiungi effetto
        </button>
      </div>

      <div className="space-y-3">
        {page.balloons.map((balloon, index) => (
          <fieldset key={balloon.id} className="space-y-2 rounded-xl border border-[#767066] p-3">
            <legend className="px-1 text-sm font-semibold">{`Balloon ${index + 1}`}</legend>
            <input
              aria-label={'Chi parla nel balloon ' + (index + 1)}
              className="w-full rounded-lg border border-[#767066] px-2 py-1 text-sm"
              value={balloon.speaker}
              maxLength={80}
              placeholder="Chi parla?"
              disabled={disabled}
              onChange={(event) => updateBalloon(balloon.id, { speaker: event.target.value })}
            />
            <textarea
              aria-label={'Testo del balloon ' + (index + 1)}
              className="w-full rounded-lg border border-[#767066] px-2 py-1 text-sm"
              rows={3}
              maxLength={600}
              placeholder="Che cosa dice?"
              value={balloon.text}
              disabled={disabled}
              onChange={(event) => updateBalloon(balloon.id, { text: event.target.value })}
            />
            <select
              aria-label={'Stile del balloon ' + (index + 1)}
              className="rounded-lg border border-[#767066] px-2 py-1 text-sm"
              value={balloon.style}
              disabled={disabled}
              onChange={(event) =>
                updateBalloon(balloon.id, { style: event.target.value as ComicBalloon['style'] })
              }
            >
              <option value="parlato">parlato</option>
              <option value="pensiero">pensiero</option>
              <option value="urlo">urlo</option>
              <option value="didascalia">didascalia</option>
            </select>
            <select
              aria-label={'Coda del balloon ' + (index + 1)}
              className="rounded-lg border border-[#767066] px-2 py-1 text-sm"
              value={balloon.tail}
              disabled={disabled}
              onChange={(event) =>
                updateBalloon(balloon.id, { tail: event.target.value as ComicBalloon['tail'] })
              }
            >
              <option value="nessuna">nessuna</option>
              <option value="sinistra">sinistra</option>
              <option value="destra">destra</option>
              <option value="basso">basso</option>
            </select>
            <button
              type="button"
              aria-label={'Elimina balloon ' + (index + 1)}
              className="flex items-center gap-2 rounded-xl border border-[#767066] px-3 py-2 text-sm font-semibold"
              disabled={disabled}
              onClick={() => removeBalloon(balloon.id)}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Elimina
            </button>
          </fieldset>
        ))}
      </div>

      <div className="space-y-3">
        {page.captions.map((caption, index) => (
          <fieldset key={caption.id} className="space-y-2 rounded-xl border border-[#767066] p-3">
            <legend className="px-1 text-sm font-semibold">{`Didascalia ${index + 1}`}</legend>
            <textarea
              aria-label={'Testo della didascalia ' + (index + 1)}
              className="w-full rounded-lg border border-[#767066] px-2 py-1 text-sm"
              rows={2}
              maxLength={300}
              value={caption.text}
              disabled={disabled}
              onChange={(event) => updateCaption(caption.id, { text: event.target.value })}
            />
            <select
              aria-label={'Posizione della didascalia ' + (index + 1)}
              className="rounded-lg border border-[#767066] px-2 py-1 text-sm"
              value={caption.position}
              disabled={disabled}
              onChange={(event) =>
                updateCaption(caption.id, {
                  position: event.target.value as ComicCaption['position'],
                })
              }
            >
              <option value="alto">alto</option>
              <option value="basso">basso</option>
            </select>
            <button
              type="button"
              aria-label={'Elimina didascalia ' + (index + 1)}
              className="flex items-center gap-2 rounded-xl border border-[#767066] px-3 py-2 text-sm font-semibold"
              disabled={disabled}
              onClick={() => removeCaption(caption.id)}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Elimina
            </button>
          </fieldset>
        ))}
      </div>

      <div className="space-y-3">
        {page.sfx.map((effect, index) => (
          <fieldset key={effect.id} className="space-y-2 rounded-xl border border-[#767066] p-3">
            <legend className="px-1 text-sm font-semibold">{`Effetto ${index + 1}`}</legend>
            <input
              aria-label={'Testo dell\u2019effetto ' + (index + 1)}
              className="w-full rounded-lg border border-[#767066] px-2 py-1 text-sm"
              value={effect.text}
              maxLength={80}
              disabled={disabled}
              onChange={(event) => updateSfx(effect.id, { text: event.target.value })}
            />
            <input
              aria-label={'Rotazione dell\u2019effetto ' + (index + 1)}
              className="w-full rounded-lg border border-[#767066] px-2 py-1 text-sm"
              type="number"
              min={-45}
              max={45}
              value={effect.rotation}
              disabled={disabled}
              onChange={(event) => updateSfx(effect.id, { rotation: Number(event.target.value) })}
            />
            <button
              type="button"
              aria-label={'Elimina effetto ' + (index + 1)}
              className="flex items-center gap-2 rounded-xl border border-[#767066] px-3 py-2 text-sm font-semibold"
              disabled={disabled}
              onClick={() => removeSfx(effect.id)}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Elimina
            </button>
          </fieldset>
        ))}
      </div>

      {page.balloons.length + page.captions.length + page.sfx.length === 0 && (
        <p className="text-sm text-[#57534E]">
          Aggiungi un balloon, una didascalia o un effetto sonoro.
        </p>
      )}
    </div>
  );
}
