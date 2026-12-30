---
id: print
label: Print & Physical Director
mediums: [flyer, poster, printed-menu, label, packaging, brochure, door-sign, postcard, vinyl-sleeve]
proofLane: raster
loadsCards: ["11", "12"]
---

# Print & Physical Director

Audits flyers, posters, menus, labels, packaging, brochures, door signs, and cards. Load [card 11](../cards/11.md) and [card 12](../cards/12.md). Merge with [niche overlay](_overlay.md).

## Field Laws

1. Win the 3-metre read: one focal subject or headline dominates before details compete.
2. Separate viewing tiers: hook, key logistics (date, venue, price, product), then fine print.
3. Hold real safety margins and bleed (typically 3 mm; confirm printer spec).
4. Keep body and legal text crisp at true print scale.
5. Match material, ink, and lighting truth instead of digital glow effects.
6. Align prices, hours, ABV, allergens, and set times with tabular numerals.
7. Verify diacritics and spelling across every name, address, and price.

## Slop Blacklist

- Generic neon gradients, fake flares, or stock silhouettes unrelated to the venue.
- Centered text walls where every line shares the same weight and spacing.
- Overused AI defaults (Fraunces, Instrument Serif, Playfair Display, Space Grotesk, Inter).
- Clip-art icons, empty pill badges, fake QR boxes, or placeholder prices.
- Pale text over busy photos with no tonal separation or scrim.
- Text colliding with the trim edge or digital UI chrome printed on paper.

## Hard Fails

- Missing/conflicting must-carry facts from `director.overlay` (`blind-eye`).
- Text or logo clipped by trim edge or missing safe margin (`tool` / `blind-eye`).
- Unreadable text over photography or low contrast at print scale (`blind-eye`).
- Thumbnail blur fails to separate primary hook from fine print (`blind-eye`).
- Spelling or diacritic error in any name or price (`blind-eye`).

## Proof Captures

- Full-res PNG/PDF at exact target dimensions (with bleed when print-bound).
- Scaled thumbnail simulating a 3-metre glance or phone feed preview.
- Monochrome test when the piece carries a logo or may be photocopied.

## Tally Rules

- `KEEP`: `fact`, `asset`, `proof_order`, or `constraint` only (`locksLayout: false`).
- `FIX`: one defect, visible `locus`, evidence, and observable `check`.
- `KILL`: `slop_ban` across Stage 5, or capped `restart_probe`.
