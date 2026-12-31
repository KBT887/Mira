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
2. Balance graphic weight across all 4 quadrants with subject-authentic artwork (no accidental dead voids).
3. Anchor date, venue, full street address, price, and lineup on one cohesive alignment spine at legible scale (no tiny dim grey address or stranded corner lineup).
4. Use refined expressive display typography (never raw blunt `Arial Black`/`Impact` walls).
5. Hold real safety margins and bleed (typically 3 mm; confirm printer spec) without clipping art or text.
6. Match material, ink, and lighting truth instead of digital glow; never put dim grey text on dark/colored stock.
7. Align prices, hours, ABV, allergens, and set times with tabular numerals; verify every name, address, price, and diacritic.

## Slop Blacklist

- Generic neon gradients, fake flares, or stock silhouettes unrelated to the venue.
- Accidental dead void quadrants, detached corner lineups, or uniform centered text walls.
- Raw blunt `Arial Black`/`Impact` walls or AI defaults (Fraunces, Instrument Serif, Playfair Display, Space Grotesk, Inter).
- Clip-art icons, empty pill badges, fake QR boxes, or placeholder prices.
- Dimmed unreadable street addresses, pale text over busy art, clipped artwork, or digital UI chrome on paper.

## Hard Fails

- Missing/conflicting must-carry facts from `director.overlay` (`blind-eye`).
- Clipped artwork, text, or logo, or missing safe margin (`tool` / `blind-eye`).
- Accidental dead void quadrant, detached corner lineup, or dimmed unreadable street address (`blind-eye`).
- Low contrast at print scale, failed 3-metre thumbnail separation, or spelling/diacritic error (`blind-eye`).

## Proof Captures

- Full-res PNG/PDF at target dimensions (with bleed when print-bound) + scaled `390` thumb.
- Monochrome test when carrying a logo or photocopied.
- Winner Polish inspection on BOTH `native` + `390` thumb renders before delivery.

## Tally Rules

- `KEEP`: `fact`, `asset`, `proof_order`, or `constraint` only (`locksLayout: false`).
- `FIX`: one defect, visible `locus`, evidence, and observable `check`.
- `KILL`: `slop_ban` across Stage 5, or capped `restart_probe`.
- Anti-sterilization: refine composition and contrast rather than killing authentic music/venue/cultural artwork into bare text. Require Winner Polish (`native` + `390` thumb) before delivery.
