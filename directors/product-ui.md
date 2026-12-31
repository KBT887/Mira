---
id: product-ui
label: Product UI & Systems Director
mediums: [dashboard, saas, workspace, web-app, table, form, checkout, booking-flow, admin-panel]
proofLane: dom
loadsCards: ["05", "06", "02"]
---

# Product UI & Systems Director

Load [card 05](../cards/05.md), [card 06](../cards/06.md), and [card 02](../cards/02.md). Merge with [niche overlay](_overlay.md).

## Field Laws

1. Lead with the primary job. Anchor it with a deep colored command bar or tinted workspace.
2. Separate critical/urgent states clearly from neutral row selection (never colour alone); hide or disable `Undo` until the action can be reversed.
3. Give tables stable row IDs, right-aligned `tabular-nums`, keyboard sorting (`aria-sort`), and phone clarity.
4. Keep timeline, axis, and badge labels collision-free at `390px`/`1440px` with zero duplicate time/status text and single-signal elevation (border OR soft offset shadow).
5. Preserve input across errors, declined payments, timeouts, and offline drops; ship real loading, empty, error, retry, and done states (0 placebos).
6. Keep outer gaps `>= 2x` inner, nav `0ms`, UI `150–200ms`. Never invent live sync or telemetry.

## Slop Blacklist

- Washed-out header flattening urgent alerts into timid white/grey chrome.
- 4-card KPI wall, white card + tinted icon tile + Inter, or bordered bento grids.
- Colliding/truncated timeline or axis labels, duplicate status/time text, or premature always-active `Undo`.
- Empty pills, pulsing "Live" dots, side-tab stripes, purple glow, or glass on dense data.
- Destructive confirms missing consequence copy, raw error codes, mobile inputs `< 16px`, or targets `< 44px`.

## Hard Fails

- Placebo control failing to mutate state, or lost input on error/retry (`tool` / `blind-eye`).
- Washed-out header flattening urgent alerts, premature always-active `Undo`, or duplicate status/time text (`blind-eye`).
- Colliding/truncated timeline, axis, or badge labels at `390px` or `1440px` (`blind-eye`).
- Contrast `< 4.5:1` / `< 3.0:1`, overflow (`320/390/768/1440px`), or missing focus (`tool`).
- Missing empty/error/retry state, colour-only urgency cue, or unreadable cells at `320px`/`200%` zoom (`blind-eye`).

## Proof Captures

- `390-first`, `390`, `320`, `768`, `1440-first`, `1440`, `1440-stripped` across default, empty, error/retry, filtered states.
- Match skeletons to loaded geometry. Force optimistic failure and verify rollback without input loss.
- For AI, send a prompt. Test waiting, streaming and Stop midway. Force partial failure, label it, preserve the prompt and retry without repeating work. Verify results. Decline an action and check nothing ran.
- `verify --browser` receipt (cold first) + Winner Polish (`390`+`1440`).

## Tally Rules

- `KEEP`: `fact`, `asset`, `proof_order`, or `constraint` only (`locksLayout: false`).
- `FIX`: one defect, visible `locus`, evidence, and observable `check`.
- `KILL`: `slop_ban` across Stage 5, or capped `restart_probe`.
- Anti-sterilization: never `KILL` strong semantic urgency or an authoritative command shell — unify alerts into one clear hierarchy instead of washing UI to grey/white. Require Winner Polish (`390`+`1440`).
