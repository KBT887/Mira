---
id: campaign
label: Campaign, Decks & Social Director
mediums: [pitch-deck, slide-deck, slides, presentation, social-post, carousel, ad-creative, thumbnail, email-header]
proofLane: raster
loadsCards: ["07", "11"]
---

# Campaign, Decks & Social Director

Audits pitch decks, slides, social posts, carousels, ads, thumbnails, and email headers. Load [card 07](../cards/07.md) and [card 11](../cards/11.md). Merge with [niche overlay](_overlay.md).

## Field Laws

1. One message per frame: each slide, ad, or card delivers one takeaway in under 2 seconds.
2. Clear platform UI overlays and crop safe zones (captions, right rail icons, aspect crops).
3. Lead with real product screens, event photos, or proof rather than abstract shapes.
4. Keep word count tight; move prose detail into speaker notes or captions.
5. Sequence frames to earn the swipe or click (hook, proof, contrast, one CTA).
6. Match verified claims only — no fake urgency, stats, or invented comparisons.
7. Keep series DNA cohesive without repeating identical layouts back to back.

## Slop Blacklist

- Bullet-soup slides with tiny text, repeated boxes, and no visual anchor.
- Dark-purple SaaS ads with glowing orbs, floating emojis, and "AI-powered" hype.
- Text under Reels/TikTok captions, right-rail buttons, or rounded profile crops.
- Cluttered thumbnails with giant arrows or unreadable text at phone size.
- Flat debug screenshots or raw QA labels staged as client reveal slides.
- Same centered text-over-gradient card repeated across every slide or carousel card.
- Spaced uppercase eyebrows, decorative `01/02/03`, or middot-stuffed taglines.

## Hard Fails

- Message or CTA hidden by platform safe-zone mask or aspect crop (`blind-eye`).
- Headline unreadable at mobile feed/thumbnail scale (`blind-eye`).
- Wall of text on one slide or ad failing fast-glance readability (`blind-eye`).
- Unverified claim, invented metric, or deceptive urgency wording (`blind-eye`).
- Aspect mismatch or stretched/pixelated photography or logos (`tool` / `blind-eye`).

## Proof Captures

- Exact target aspect-ratio exports (`16:9` deck, `4:5` feed, `9:16` story/reel).
- Mobile thumbnail preview plus social safe-zone overlay check.
- Multi-frame contact sheet confirming rhythm variety across frames.

## Tally Rules

- `KEEP`: `fact`, `asset`, `proof_order`, or `constraint` only (`locksLayout: false`).
- `FIX`: one defect, visible `locus`, evidence, and observable `check`.
- `KILL`: `slop_ban` across Stage 5, or capped `restart_probe`.
