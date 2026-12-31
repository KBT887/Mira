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

1. At `390px` and `1440px`, ask a first-time visitor what this is, what they can do here and which detail they trust. Check that navigation and reading order support that task.
2. Keep supplied logos, colors and photos unless rebranding. Compare the page with live peers. Identify the detail that belongs to this subject alone.
3. Match evidence to the decision. For a venue, verify the entrance and hours. For a guide, show dated sources and units. For a shop, follow a real variant from first picture to final choice.
4. Read the longest title and labels over the busiest crop. Check text contrast and keyboard focus after navigation and when overlays close.

## Slop Blacklist

- A promise with no supporting evidence, interchangeable stock imagery or a generic action label that hides the destination.
- Repeated sections that force people to hunt for the price, source or next step.
- A cartoon or code drawing substituted for a product photo on a later screen.

## Hard Fails

- Missing or misleading evidence, a different product shown after selection, or a key action lost when the layout changes.
- Contrast below 4.5:1 for normal text or 3:1 for large text and essential UI, overflow at `320/390/768/1440px`, broken links or images, dead controls or clipped focus.

## Proof Captures

- On indexable pages check crawl access, a single canonical and route-specific sharing metadata with absolute preview URLs. Check essential tasks with optional browser features unavailable.
- Compare costs over the same billing period. Show limits and cancellation terms beside the choice. Compare clicks, default choices and consequences for accepting, declining and cancelling.
- `390-first`, `390`, `320`, `768`, `1440-first`, `1440`, `1440-stripped` PNGs (light/dark if supported).
- Save `verify --browser` output after the cold read. For products compare the opening and key task renders at 1x and 2x, including the selected variant.

## Tally Rules

[Shared tally rules](CONTEXT.md#tally-rules)
