# Independent Review & Learning Protocol

Safeguard 6 requires a fresh reviewer independent of the builder. Begin with §3 before opening the brief, other renders, rationale or diagnostics.

## 1. Safeguard 5 — Prevent False Completion (6 Observable Evidence Pillars)

Check all 6 against the finished work. Missing proof blocks completion.

1. Inspect the actual desktop and mobile renders in supported themes, including zoom and the changed task.
2. Exercise controls and recovery. Confirm the intended result persists.
3. Measure contrast and test keyboard focus, access and reduced motion.
4. Verify visible facts and images against dated primary evidence.
5. Compare the rendered result with `DESIGN.md`, 3-tier OKLCH `tokens.css` and `tokens.json`, [craft §6](../03_create/craft.md#6-non-negotiable-slop-bans-owner-rules--2nd-gen-tells) and `lint-copy`. Recheck the SHA-256 receipt against the actual build. Web requires `verify --browser --scheme both --receipt` and artwork uses `verify-print`.
6. Preserve the independent cold read, blind comparison with real leaders, findings and working elements to keep.

For v6+ Light work, confirm `review.modelFamily` differs from `creation.authorModelFamily`. Apply the matched director to the actual repair. Verify any static exception by trying the task.

## 2. Existing probe and tally jobs

For legacy jobs requiring a probe and any submitted probe or tally, run `node _tools/mira.mjs check-tally <private-job.json>`. Give a fresh reviewer from another model family only the `director-packet` and probe. Match the current path, document visible defects and apply the [tally rules](../directors/CONTEXT.md#tally-rules). Honor rejections and restart limits. Keep this reviewer out of final approval. New jobs judge the real drafts directly.

## 2b. Stage 6 Final Slop & Divergence Gate (`check-final-gate`)

Give a fresh judge from another model family only `final-gate-packet` and the actual renders. Exclude builders, previous reviewers and contributors to fixes. From v9 keep pitches, `concept.composition` and originality evidence away from the judge. The judge compares the actual images with those of real category peers and says what visibly sets each draft apart. Owner selection and later fixes must keep the art direction that earned the choice. Familiar controls remain valid when they serve the task.

From v10, look at the smaller render first. For every passing direction, even a lone survivor, write `firstRead` in your own words. Name the visible cue and where it sits (`cue`, 8+ characters), what someone would do and expect or learn (`meaning`, 12+), and what makes the composition recognizable at both sizes (`signature`, 12+). If you need the pitch to explain it, return it for repair or drop it.

From v11 check that the strongest cue leads to the first action or distinction. Predict the result before opening `decisionPath`. Record what changed or what the static comparison reveals in `meaning`. Reject a missing changed view on interactive work. A new theme, a shifted crop or a second opening cannot show the consequence. In `signature` name the relationship a plain list would lose. If only decoration disappears, return the draft for a new composition. Repeat both checks after polish.

From v12 compare the leading cue with the next most visible detail in `firstRead.contrast` (12+ characters). Set `firstRead.focus` to `competing` if the eye goes to the wrong place, `decorative` if removing the main device costs no understanding, or `clear` only when both checks pass. Return a failed draft to its own builder or drop it. Keep the failed evidence privately. After a repair update the renders and receipt, reset the slot to pending and clear its first read for a fresh blind judge.

1. Inspect each draft with the matched director and niche checks. In `renderPaths` keep the receipt target and both original PNGs. Pair 390px and 1440px for web, 320px and 390px for native, or thumbnail and full artwork. Verify `proofPath`, `prescanPassed` and both web color schemes. Follow [paired judging](../directors/CONTEXT.md#stage-6--paired-judging) for private judge tests, optional from v6. Honor every submitted result.
2. Compare every passing pair in `finalGate.conceptContrasts`. With labels removed, point to what changes in the idea and the visitor's experience. Distinct archetypes must retain applicable `KEEP` items in `retainedKeeps` and stay within 70% structural overlap at 32x32. Respect `maxPolishRetries` (at most 2). Record `droppedReason` for failures. Keep only genuine passes, even if just 1 of 3 survives. If all fail, stop for the owner's decision.
3. Set `finalGate.verdict` to `ready_for_selection` only when ready. Run `node _tools/mira.mjs check-final-gate <private-job.json> --require-paired-views`. Show passing drafts side by side for a 15-second choice. Give each a one-line thesis, who it suits and its biggest risk. Show where the trade-off occurs.
4. After blind judging, offer a blend when another passing draft solves a visible weakness in the preferred direction. Wait for the owner. In `finalGate.selection` record `by` (`user` or `owner`), `userWords`, `mode` and passing `selectedIds`. A `pick` needs 1 ID. A `blend` needs at least 2. In `blendNotes` name the base, what to borrow from each selected draft and how to verify the improvement. Set the verdict to `selected` and pass `node _tools/mira.mjs check-final-gate <private-job.json> --require-selection --require-paired-views` before full build.

Send the selected result through [winner polish](../03_create/craft.md#mandatory-stage-65-winner-visual-polish-loop), `check-polish` and `check-creation --require-polish`. Keep these results hidden until the independent cold read is sealed.

## 3. Blind A-before-B Critique (Cold First-Fold Before Verifier Output)

**A.** A fresh independent reviewer opens only `390-first.png`. Record what draws the eye first, what the offer or tool does and the apparent next action. Could a visitor recognize the venue and decide to go? Could someone operate the tool one-handed? Preserve uncertainty.

The coordinator records `review.reviewer`, `independentContext`, `cold390FirstChecked`, `firstThingSeen`, `purposeUnderstood` and `nextActionObvious`. While `verdict` is `pending` and `completedAt` empty, run `node _tools/mira.mjs review-proof ../job.json`. Save the returned object in `review.proof`. Only then reveal the brief and diagnostics. Changed answers, reviewer, author, brief, build, captures or handoff invalidate the seal. The digest checks consistency and timing. It cannot authenticate the reviewer.

**B.** Inspect `320`, `390`, `1440-first`, `1440` and `1440-stripped` alongside the opening and required [task views](../03_create/craft.md#mandatory-stage-65-winner-visual-polish-loop) in each supported theme. Apply §§1 and 4–7. In `review.observations` describe the task in `surface`, compare a rendered value with `tokens` and reproduce loading, empty, error, retry and done. Explain any inapplicable state. For Light, Tweak or steered work, record neighboring sections and differences in `scope`.

## 4. Factual, Source & Honesty Verification

Check every visible claim against dated `given` or `verified` sources. Reconcile prices, hours, awards, reviews, availability and automation with what the owner can actually provide. Withhold disputed claims. Check place photos against the current tenant and entrance. Confirm the source and permission for each image. Only then mark `factsVerifiedAgainstSources`.

## 5. Technical, Accessibility, Zoom & Placebo-Control Break-Testing

- **Reflow and zoom.** Check console errors and horizontal overflow at 320, 390, 768 and 1440px. Test 90% and 110% browser zoom, 200% text zoom and 4x SVG detail. Check counters, strokes and clipping. Sweep both sides of real breakpoints with menus open.
- **Contrast and focus.** Measure over actual backgrounds without rounding up. Require 4.5:1 for normal text and 3.0:1 for large text, interactive edges and focus. Walk Tab, Shift+Tab, Enter and Escape. Check immediate (0ms) `:focus-visible`, including under sticky headers. Escape closes only the top layer and restores focus.
- **Access.** Walk a complete route with a screen reader. Inspect custom widgets, landmarks, spoken names, states and announcements. Mark untested criteria unknown. Test `prefers-reduced-motion: reduce`, pause and a readable static state.
- **Controls.** Try each search, filter, sort, save, tab, form and export. Inspect the resulting data or destination. A toast proves nothing about a save. Trigger invalid input, zero results, failed loads, retry and destructive confirmation. Test [Cancel and Undo](../cards/06.md#complex-flows-ai--key-niches) against recipient and restored records. Repeat after interruption, offline use, relaunch and duplicate retry.
- **Regression.** Compare identical states before and after. Separate pre-existing defects from new ones. On a phone test browser chrome, pinch zoom, selection, keyboard reach, nested scrolling and standalone mode if shipped.
- **Tables and scripts.** At 320px and 390px compare long and short codes, padding at 200%, keyboard sorting and selection without color. Test Arabic with a Latin name and signed quantity in both directions. Inspect signs, punctuation, focus order, icons and text isolation.
- **Motion and runtime.** Reverse early and late, switch tabs, dismiss midway and re-grab a sheet. Compare a flick with a paused release. Verify the last action wins, closed layers release clicks and reduced motion still works. Trace slow actions and check loops and observers after repeat visits. Separate lab traces from real-user percentiles.
- **Layout shifts.** Repeat cold loads and actions under identical throttling. Compare old and new bounds and trace the first movement to fonts, hydration, content or scroll lock. Test post-input shifts separately from the [load diagnostic](../_tools/auditor.md). Reserve scrollbar space and preserve the visible item when prepending rows.

## 6. Blind Benchmark, `Observation / Problem / Fix` & Locked `Keep` List

Randomize unlabelled renders beside real published niche leaders at the same size and task. Try the decision each way. Where is it easier to trust, compare or finish? Identify the weakest visible detail and compare it with relevant owner approvals and rejections. Point to the exact moment this work earns an advantage or falls behind. Would you deliver it to a paying client today?

Run the [source and seam inspection](../03_create/craft.md#color-contrast--real-photography) yourself on every changed view. Follow the decision through the hardest step to completion. Fail the design if the idea becomes decoration or the next step vanishes. Reject invented details, unapproved substitutes and missing views. In `review.observations.imagery` identify the state and what you saw, or why imagery does not apply. Explicitly answer `review.looksMachineMade` after inspection.

For each `review.findings` row record `severity` (`pass`, `minor`, `major`, `critical` or `blocker`), `observation`, `problem` and `fix`. Include steps, actual result and expected result. For example, selecting “available today” leaves sold-out items in the results. Apply the filter to the displayed list and verify the empty state too. Keep a pass row for a clean review. Lock 3–5 distinct visible `.class` or `#id` selectors in `review.keepSelectors` and verify them after edits.

## 7. Failure Routing (Never Patch Slop)

- Return missing research, false claims or unsupported imagery to direction for verification.
- For a machine-made verdict or a failed central idea, revisit [the creative direction](../03_create/craft.md#2-safeguard-4--challenge-the-creative-direction). Recheck changed concepts independently and repeat affected gates and owner selection. Cosmetic edits cannot rescue the wrong idea.
- For an isolated defect, reproduce it, prove the test fails without the fix and passes with it, then retest protected elements. Refresh captures and receipts and repeat the cold read after changes.
- Missing proof, stale hashes, an unclear visual verdict or unresolved major, critical or blocker findings fail review. Set `resolved` true only after verifying the fix.

Record `keyboardChecked`, `zoom` (`browser90`, `browser110`, `text200`, `svg4x`), `interactiveControlsVerified`, `visualConsistencyChecked` and `blindBenchmarkDone` only after checking each. Set `review.completedAt` to the current ISO timestamp after inspection and record the verdict. Run `node _tools/mira.mjs check-review <private-job.json> --require-polish`. Omit the flag for Tweaks and legacy jobs without required or started polish. Present only on a pass.

## 8. Presenting to the Owner & Safeguard 7 — Continuous Learning Loop

Lead with finished work at its real size. For a site, show desktop and phone, then walk the visitor through the decisive action and its result. For a redesign, let the owner compare the same task before and after. For a new identity, show the idea in two words, black proofs at 16px and 32px and the mark in use.

Show what came next in journey order. Point out where the type, photography, color or movement helped and what you cut. Explain the remaining trade-off, what was tested and any limits or owner decision in plain language. Keep receipts, `DESIGN.md` and technical detail available behind the presentation.

For standalone HTML reviews, embed local images as inline `data:` URIs and verify a copy isolated from the asset folder.

### Safeguard 7 — Continuous Learning Loop, Owner Calibration & Telemetry

Send verified failures and owner corrections through the [learning loop](../05_learning/CONTEXT.md). Preserve the failing example and independent result. Run [both ledger checks](../05_learning/CONTEXT.md#check) before closing a correction. Only an explicit owner verdict can promote a preference. Review alone cannot authorize calibration, decoy storage or niche promotion.
