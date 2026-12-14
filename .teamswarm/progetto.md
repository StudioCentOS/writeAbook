# writeAbook worker rules

- Next.js 15 App Router, React 19, TypeScript strict, Tailwind CSS 4, Bun.
- Tests are `*.test.ts` files run with `jiti`, never vitest. Import `test` from `node:test` and `assert` from `node:assert/strict`.
- Do not edit files outside the assigned list. Do not add dependencies.
- UI copy is Italian. Code comments only for invariants or non-obvious choices.
- Firestore schema changes must match `firestore.rules` and `firebase-blueprint.json`.
- Images are never stored in Firestore. Comic page images live in IndexedDB and in the exported ZIP.
- Rust uses `printpdf 0.7` and `image 0.25`. No `unwrap()` or `expect()` without a proven invariant.
- Run nothing. The gate runs `tsc`, the test suite and `cargo` for you.
