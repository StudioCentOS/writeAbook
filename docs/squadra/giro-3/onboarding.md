---
modello: auto
tipo: file
file:
  - components/BookOnboardingWizard.tsx
  - components/FirstBookOnboarding.tsx
---
GOAL: let the author choose between a book and a comic during onboarding.

CONTEXT
`lib/editorial.ts` already exposes `OnboardingWizardInput.workType` (`'libro' | 'fumetto'`) and `OnboardingWizardInput.comicSpec` (partial `ComicSpec`), and `applyOnboardingBlueprint` persists both. `lib/comicModel.ts` exports `DEFAULT_COMIC_SPEC`, `WORK_TYPE_LABELS` and the type `WorkType`. The two onboarding components never set these fields today, so every project becomes a book. Do not touch any other file.

STEPS
1. In `components/BookOnboardingWizard.tsx`, add this import after the existing `@/lib/editorial` import block:

```ts
import {
  DEFAULT_COMIC_SPEC,
  WORK_TYPE_LABELS,
  type WorkType,
} from '@/lib/comicModel';
```

2. In the same file, add these two state hooks immediately after `const [authorName, setAuthorName] = useState(reg.authorName || '');`:

```ts
  const [workType, setWorkType] = useState<WorkType>(
    reg.workType === 'fumetto' ? 'fumetto' : 'libro'
  );
  const [comicPagesPerEpisode, setComicPagesPerEpisode] = useState<number>(
    reg.comicSpec.pagesPerEpisode || DEFAULT_COMIC_SPEC.pagesPerEpisode
  );
```

3. In `handleFinish`, inside the `const payload: OnboardingWizardInput = { ... }` object, add these two properties immediately after the line `projectFormat,`:

```ts
      workType,
      comicSpec: {
        ...reg.comicSpec,
        volumeNumber: Math.max(1, Math.round(volumeNumber || 1)),
        pagesPerEpisode: Math.max(
          1,
          Math.min(200, Math.round(comicPagesPerEpisode || DEFAULT_COMIC_SPEC.pagesPerEpisode))
        ),
      },
```

4. In the JSX, inside `{step === 1 && (` block, insert this block immediately after the opening `<div className="space-y-5">` line, before the existing `<div>` with the `onboarding-wizard-title` heading:

```tsx
              <div>
                <p className="mb-2 text-sm font-semibold text-[#292524]">
                  Che cosa stai creando?
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(['libro', 'fumetto'] as WorkType[]).map((option) => {
                    const selected = workType === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setWorkType(option)}
                        className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors ${
                          selected
                            ? 'border-[#2B4C7E] bg-[#2B4C7E] text-[#FCFBF7]'
                            : 'border-[#E2DACB] bg-[#F6F2EA] text-[#292524] hover:border-[#2B4C7E]/50'
                        }`}
                      >
                        {WORK_TYPE_LABELS[option]}
                      </button>
                    );
                  })}
                </div>
                {workType === 'fumetto' && (
                  <div className="mt-3">
                    <label
                      htmlFor="onboard-pages-per-episode"
                      className="block text-sm font-semibold text-[#292524]"
                    >
                      Quante tavole per episodio?
                    </label>
                    <input
                      id="onboard-pages-per-episode"
                      type="number"
                      min={1}
                      max={200}
                      value={comicPagesPerEpisode}
                      onChange={(event) =>
                        setComicPagesPerEpisode(
                          Math.max(1, Math.min(200, Number(event.target.value) || 1))
                        )
                      }
                      className="mt-1 min-h-[42px] w-28 rounded-xl border border-[#D8CFC0] bg-[#F6F2EA] px-3.5 py-2 text-sm text-[#292524] focus:border-[#2B4C7E] focus:bg-[#FCFBF7]"
                    />
                    <p className="mt-1 text-xs text-[#6B6258]">
                      Puoi cambiare il numero di episodi e tavole anche dopo.
                    </p>
                  </div>
                )}
              </div>
```

5. In the review step, replace these two exact strings:

```text
                  Capitoli previsti e copertina
```

with:

```text
                  {workType === 'fumetto' ? 'Episodi previsti e copertina' : 'Capitoli previsti e copertina'}
```

and

```text
                        Quanti capitoli iniziali prepariamo?
```

with:

```text
                        {workType === 'fumetto' ? 'Quanti episodi iniziali prepariamo?' : 'Quanti capitoli iniziali prepariamo?'}
```

and

```text
                        {plannedChapterCount} capitoli
```

with:

```text
                        {plannedChapterCount} {workType === 'fumetto' ? 'episodi' : 'capitoli'}
```

6. In `components/FirstBookOnboarding.tsx`, add this import after the existing `@/lib/editorial` import block:

```ts
import {
  DEFAULT_COMIC_SPEC,
  WORK_TYPE_LABELS,
  type WorkType,
} from '@/lib/comicModel';
```

7. In the same file, add these two state hooks immediately after `const [projectFormat, setProjectFormat] = useState<ProjectFormat>(` block, that is after the line `);` that closes it:

```ts
  const [workType, setWorkType] = useState<WorkType>(
    initialState.registry.workType === 'fumetto' ? 'fumetto' : 'libro'
  );
  const [comicPagesPerEpisode, setComicPagesPerEpisode] = useState<number>(
    initialState.registry.comicSpec.pagesPerEpisode || DEFAULT_COMIC_SPEC.pagesPerEpisode
  );
```

8. In `finish`, inside the `const input: OnboardingWizardInput = { ... }` object, add these two properties immediately after `projectFormat,`:

```ts
      workType,
      comicSpec: {
        ...initialState.registry.comicSpec,
        pagesPerEpisode: Math.max(
          1,
          Math.min(200, Math.round(comicPagesPerEpisode || DEFAULT_COMIC_SPEC.pagesPerEpisode))
        ),
      },
```

9. In the step 1 heading, replace this exact string:

```text
                  Di cosa vuoi parlare nel tuo libro?
```

with:

```text
                  {workType === 'fumetto' ? 'Di che storia parla il tuo fumetto?' : 'Di cosa vuoi parlare nel tuo libro?'}
```

and replace this exact paragraph:

```text
                  Puoi raccontare a voce, senza preparare un testo. Anche poche frasi vanno bene.
```

with:

```text
                  {workType === 'fumetto'
                    ? 'Racconta la storia, i personaggi e come finisce. Anche poche frasi vanno bene.'
                    : 'Puoi raccontare a voce, senza preparare un testo. Anche poche frasi vanno bene.'}
```

10. In step 3 (`Prepariamo il tuo spazio`), insert this block immediately after the opening `<section className="space-y-5">` and before the existing heading `<div>`:

```tsx
              <div>
                <p className="mb-2 text-base font-semibold">Che cosa stai creando?</p>
                <div className="grid grid-cols-2 gap-2">
                  {(['libro', 'fumetto'] as WorkType[]).map((option) => {
                    const selected = workType === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setWorkType(option)}
                        disabled={isBusy}
                        className={`min-h-[52px] rounded-xl border px-4 py-3 text-left text-base font-semibold transition-colors ${
                          selected
                            ? 'border-[#2B4C7E] bg-[#2B4C7E] text-[#FCFBF7]'
                            : 'border-[#E2DACB] bg-[#FAF8F3] text-[#3F3A34]'
                        }`}
                      >
                        {WORK_TYPE_LABELS[option]}
                      </button>
                    );
                  })}
                </div>
                {workType === 'fumetto' && (
                  <div className="mt-3">
                    <label
                      htmlFor="first-book-pages-per-episode"
                      className="block text-base font-semibold"
                    >
                      Quante tavole per episodio?
                    </label>
                    <input
                      id="first-book-pages-per-episode"
                      type="number"
                      min={1}
                      max={200}
                      value={comicPagesPerEpisode}
                      onChange={(event) =>
                        setComicPagesPerEpisode(
                          Math.max(1, Math.min(200, Number(event.target.value) || 1))
                        )
                      }
                      disabled={isBusy}
                      className="mt-1 min-h-[48px] w-32 rounded-xl border border-[#D8CFC0] bg-[#FAF8F3] px-4 py-2 text-base focus:border-[#2B4C7E] focus:outline-none"
                    />
                  </div>
                )}
              </div>
```

11. In step 3, change the author label from `Nome dell’autore` to `Nome dell’autore` unchanged, and change the title label and placeholder:
replace this exact string:

```text
                  Titolo del libro <span className="font-normal text-[#756D63]">(facoltativo)</span>
```

with:

```text
                  {workType === 'fumetto' ? 'Titolo del fumetto' : 'Titolo del libro'}{' '}
                  <span className="font-normal text-[#756D63]">(facoltativo)</span>
```

12. Do nothing else.

CHECK
- Both onboarding forms send `workType` and `comicSpec.pagesPerEpisode` in the payload.
- The work type switch is visible in step 1 of `BookOnboardingWizard` and step 3 of `FirstBookOnboarding`.
- Comic wording appears only when `workType === 'fumetto'`.
- The only files changed are `components/BookOnboardingWizard.tsx` and `components/FirstBookOnboarding.tsx`.
