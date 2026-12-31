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

1. Follow the primary task. Can people find the next action and see what changed?
2. Select an urgent row. Check that urgency stays distinct from selection and keyboard focus.
3. Sort by keyboard. Confirm selection by ID and compare the announced order with the rows.
4. Test the longest labels and busiest timeline.
5. Disconnect during a save. Reconnect and retry. Confirm one update to the intended record.
6. Trace sync status to a real event. Check the displayed time after a stale response.

## Slop Blacklist

- Metrics without units or time range, status indicators with no underlying event, or controls that obscure the record being changed.
- Destructive actions with unclear consequences, raw error codes or targets below card 05 minimums.

## Hard Fails

- Controls with no effect or lost input on retry.
- An urgent state hidden by selection, `Undo` active before a change, or duplicate status/time text.
- Colliding/truncated timeline, axis, or badge labels at `390px` or `1440px`.
- Contrast below 4.5:1 for normal text or 3:1 for large text and essential UI, overflow (`320/390/768/1440px`), or missing focus.
- Missing empty/error/retry state, colour-only urgency cue, or unreadable cells at `320px`/`200%` zoom.

## Proof Captures

- Start bars at zero. Show units and exact values. Test touch, keyboard and blank plot clicks. In shared views test stale presence, reconnects and edit conflicts.
- `390-first`, `390`, `320`, `768`, `1440-first`, `1440`, `1440-stripped` across default, empty, error/retry, filtered states.
- Check source limits and nulls in the actual component. Compare normal data with missing media, mixed scripts, emoji sequences, unbroken strings and large counts. Test one item and both sides of page boundaries. Record the failing value and component.
- Match skeletons to loaded geometry. Force optimistic failure and verify rollback without input loss.
- For AI, test waiting, streaming and Stop midway. Force a partial failure, label it, keep the prompt and retry without repeating work. Verify results. Decline an action and check nothing ran.
- Save the `verify --browser` receipt after the cold read.

## Tally Rules

[Shared tally rules](CONTEXT.md#tally-rules)
