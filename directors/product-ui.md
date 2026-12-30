---
id: product-ui
label: Product UI & Systems Director
mediums: [dashboard, saas, workspace, web-app, table, form, checkout, booking-flow, admin-panel]
proofLane: dom
loadsCards: ["05", "06", "02"]
---

# Product UI & Systems Director

Audits dashboards, SaaS workspaces, admin panels, tables, forms, checkout, and booking flows. Load [card 05](../cards/05.md), [card 06](../cards/06.md), and [card 02](../cards/02.md). Merge with [niche overlay](_overlay.md).

## Field Laws

1. Lead with the primary operational job and one clear action; tuck secondary chrome away.
2. Give tables stable row identity, right-aligned `tabular-nums`, keyboard sorting (`aria-sort`), and phone clarity.
3. Keep user input across errors, declined payments, timeouts, and offline drops.
4. Build real loading, empty, error, retry, and done states — zero toast-only placebos.
5. Make urgency, selection, and destructive actions clear without colour alone.
6. Size spacing intentionally (outer gap `>= 2x` inner gap); keep feedback crisp (`0ms` nav, `150–200ms` UI).
7. Never invent live sync, background charging, or fake telemetry numbers.

## Slop Blacklist

- Generic 4-card KPI wall with fake green arrows burying the workflow.
- White card + tinted icon tile + Inter monoculture, or bordered bento grids.
- Empty status pills, pulsing "Live" dots, or fake charts with meaningless axes.
- Side-tab card stripes, purple/indigo AI glow, or glassmorphism on dense data.
- Destructive confirms missing Undo/consequence copy, or blaming raw error codes.
- Mobile inputs `< 16px`, touch targets `< 44px`, or exposed developer jargon.

## Hard Fails

- Placebo control failing to mutate real UI/data state (`tool`).
- Lost user input on validation error, declined card, or retry (`blind-eye`).
- Contrast `< 4.5:1` text / `< 3.0:1` UI, overflow at `320/390/768/1440px`, or missing focus (`tool`).
- Missing empty, error, or retry state on a primary data view (`blind-eye`).
- Colour-only status cue or unreadable table cells at `320px` and `200%` zoom (`blind-eye`).

## Proof Captures

- `390-first`, `390`, `320`, `768`, `1440-first`, `1440`, and `1440-stripped` PNGs across default, empty, error/retry, and filtered states.
- `verify --browser` receipt (read only after cold inspection).

## Tally Rules

- `KEEP`: `fact`, `asset`, `proof_order`, or `constraint` only (`locksLayout: false`).
- `FIX`: one defect, visible `locus`, evidence, and observable `check`.
- `KILL`: `slop_ban` across Stage 5, or capped `restart_probe`.
