---
name: anime-comic-episode-studio
description: Produce a complete dual-format daily episode ready for both comic/manga reading and 10-12 minute animated cartoon post-production.
---

# Anime Comic Episode Studio

Generate a complete, production-ready episode in a single pass that works both as a sequential comic/manga chapter and as a 10-12 minute animated cartoon after post-production.

## When to Use

- The user asks to generate a complete daily episode (for Onde Granata or any new series).
- The user wants both a comic/manga layout and a 10-12 minute cartoon script from the same set of generated images.
- The user asks to maximize image generation with consistent characters across scenes.

## Steps

1. Lock the series bible before generating anything:
   - Default series (Onde Granata): Lollo (Lorenzo Ferraro, 16, #10 striker, messy curly dark hair, white nose bandage, garnet-red jersey) and Andy (Andrea Esposito, 16, #1 goalkeeper, short spiky dark hair, left eyebrow scar, petrol-green jersey and gloves), set in Salerno (Lungomare, Castello Arechi, local pitch, stadium silhouette).
   - For any other series, define explicit visual locks for each protagonist, color palette, and setting before the first image.
   - Never include real club crests, commercial brands, or copyrighted logos in image prompts.

2. Generate sequential keyframes one at a time for visual continuity:
   - Use 16:9 aspect ratio for full 10-12 minute cartoon episodes (note 9:16 safe-zone cropping for Shorts spin-offs).
   - Structure scenes across a classic anime arc: B&W manga prologue, B&W-to-color transition burst, setup and rising action, crisis/turning point, emotional beat, climax, and cliffhanger.
   - Keep text and speech bubbles out of the base image prompts so lettering is applied cleanly in post-production.

3. Write the full 10-12 minute master script and dual-use post-production blueprint:
   - Provide exact timecodes totaling 10:00 to 12:00.
   - For each scene include: Comic Panel caption/speech bubbles (`dialogues.json` ready), Cartoon Voiceover & Dialogue, Camera & Motion Blueprint, and Audio/SFX/Music cues.
   - Add a Shorts extraction map identifying 3 clips (35-45s each) cuttable from the same episode for daily 08:00 / 14:00 / 20:00 publishing.
