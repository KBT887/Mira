---
id: web
label: Web & Editorial Director
mediums: [website, landing-page, venue-site, storefront, editorial-guide, portfolio, docs]
proofLane: dom
loadsCards: ["07", "13", "14"]
---

# Web & Editorial Director

Audits websites, landing pages, venues, storefronts, portfolios, and reading guides. Load [card 07](../cards/07.md), [card 13](../cards/13.md), and [card 14](../cards/14.md). Merge with [niche overlay](_overlay.md).

## Field Laws

1. Pass the `390px` and `1440px` first-fold cold test: purpose, proof, and action appear fast.
2. Let the real subject own the frame instead of stacked UI boxes.
3. Vary section rhythm by content job; never repeat identical 3-column card rows.
4. Keep an existing client's real logo, brand colors, and photos unless rebranding.
5. Keep copy tight (`45–75ch` measure) with normal-case labels.
6. Ground typography and controls in live niche leaders, not antique defaults.
7. State verified facts only: no invented reviews, metrics, or placeholder banners.

## Slop Blacklist

- Flat solid-color hero + giant headline + thin-line list template.
- Cream `#F4F1EA` + terracotta `#D97757`, or italic serif word in a sans headline.
- White card + tinted icon tile + Inter SaaS default, or dark 6-box bento grid.
- Spaced uppercase eyebrows (`>0.03em`), decorative `01/02/03`, or pulsing dots.
- Side-tab card stripes, purple/cyan gradients, or gratuitous glass glow.
- "Sample data" banners or raw code SVGs pretending to be photography.
- `'A · B · C'` middots, `'WORD — fragment'` heads, `'→'` CTAs, or cast names (`Priya`, `Marcus`, `Lumen`).

## Hard Fails

- Missing primary proof (entrance/hours, real product photo, dated source) (`blind-eye`).
- Contrast `< 4.5:1` text / `< 3.0:1` UI, or overflow at `320/390/768/1440px` (`tool`).
- Dead placebo button, broken local link/image, or clipped `:focus-visible` (`tool`).
- Unreadable headline over busy imagery or wall of explanatory text (`blind-eye`).
- Failed blind comparison vs. leaders or decoy slop passed (`blind-eye`).

## Proof Captures

- `390-first`, `390`, `320`, `768`, `1440-first`, `1440`, and `1440-stripped` PNGs (light/dark if supported).
- `verify --browser` output (hidden until cold read finishes).

## Tally Rules

- `KEEP`: `fact`, `asset`, `proof_order`, or `constraint` only (`locksLayout: false`).
- `FIX`: one defect, visible `locus`, evidence, and observable `check`.
- `KILL`: `slop_ban` across Stage 5, or capped `restart_probe`.
