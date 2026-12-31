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
2. Select an urgent row. Its status must remain distinguishable after selection and on keyboard focus.
3. Sort by keyboard and check that the same record stays selected by ID. Verify the announced order against the visible rows.
4. Test the longest labels and busiest timeline before approving the default view.
5. Disconnect during a save. Reconnect and retry. Confirm exactly one update reached the intended record.
6. Trace the sync indicator or telemetry to a real event. Simulate a stale response and check the displayed time.

## Slop Blacklist

- 4-card KPI wall, white card + tinted icon tile + Inter, or bordered bento grids.
- Empty pills, pulsing "Live" dots, side-tab stripes, purple glow, or glass on dense data.
- Destructive confirms missing consequence copy, raw error codes or mobile inputs and targets below card 05 minimums.

## Hard Fails

- Placebo control failing to mutate state, or lost input on error/retry (`tool` / `blind-eye`).
- Washed-out header flattening urgent alerts, premature always-active `Undo`, or duplicate status/time text (`blind-eye`).
- Colliding/truncated timeline, axis, or badge labels at `390px` or `1440px` (`blind-eye`).
- Contrast `< 4.5:1` / `< 3.0:1`, overflow (`320/390/768/1440px`), or missing focus (`tool`).
- Missing empty/error/retry state, colour-only urgency cue, or unreadable cells at `320px`/`200%` zoom (`blind-eye`).

## Proof Captures

- Check chart units and zero baselines on comparison bars. Let keyboard users inspect individual values. Empty plot space must not select an unrelated mark. Test stale presence, reconnection and conflicting edits in shared views.

- `390-first`, `390`, `320`, `768`, `1440-first`, `1440`, `1440-stripped` across default, empty, error/retry, filtered states.
- Map field limits and nullability to real data sources. Compare normal and stressed fixtures in the actual container. Combine missing media, mixed scripts, emoji sequences, unbroken strings and large counts. Check one item and both sides of pagination boundaries. Record the triggering value and component.
- Match skeletons to loaded geometry. Force optimistic failure and verify rollback without input loss.
- For AI, send a prompt. Test waiting, streaming and Stop midway. Force partial failure, label it, preserve the prompt and retry without repeating work. Verify results. Decline an action and check nothing ran.
- `verify --browser` receipt (cold first) + Winner Polish (`390`+`1440`).

## Tally Rules

[Shared tally rules](CONTEXT.md#tally-rules)

- Anti-sterilization: never `KILL` strong semantic urgency or an authoritative command shell — unify alerts into one clear hierarchy instead of washing UI to grey/white. Require Winner Polish (`390`+`1440`).
