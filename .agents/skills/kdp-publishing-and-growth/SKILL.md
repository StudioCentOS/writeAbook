---
name: kdp-publishing-and-growth
description: Prepare Amazon KDP print-ready comic books, manga volumes, coloring books, and organic launch campaigns from existing animated/comic episodes using a Rust-only PDF pipeline.
---

# KDP Publishing and Growth

Turn existing episode assets into print-ready Amazon KDP books (comic volumes, manga editions, coloring books, and low-content notebooks) paired with an organic YouTube-to-KDP sales funnel.

## When to Use

- The user wants to package episodes into an Amazon KDP paperback or Kindle Unlimited volume.
- The user needs KDP SEO metadata (title, subtitle, 7 backend keywords, categories, HTML description, back-cover blurb).
- The user wants to spin off coloring books or low-content notebooks from existing B&W manga frames.
- The user asks for Rust-only automation code (`tools/kdp-builder`) to build 300 DPI KDP PDFs with bleed.

## Steps

1. Define the KDP Product Spec:
   - Standard Comic/Manga Trim: 6x9 inches (152.4 x 228.6 mm) with 0.125 in (3.175 mm) bleed on top, bottom, and outside edges.
   - Volume Packaging: Group 5 episodes into a 100-120 page Tankobon volume, plus a separate B&W Coloring Book spin-off using clean line-art frames with blank backs.
   - Strictly use Rust (`tools/kdp-builder`, never Python) for local PDF generation and `flow-runner` modules.

2. Generate KDP Launch Metadata:
   - Title, Subtitle, 7 Backend Keywords (max 50 chars each), 3 categories, HTML description, back-cover blurb, and AI-generated content disclosure checklist.

3. Connect the Organic Growth Funnel:
   - YouTube Shorts (3/day) -> Full 10-12 min YouTube Episode -> Pinned link to Amazon KDP Volume.
   - Back-of-book QR code -> YouTube Channel + Free Community to drive 48-hour launch velocity.
   - Final publication on the KDP portal always requires explicit human approval and action.
