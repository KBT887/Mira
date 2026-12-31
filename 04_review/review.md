# Independent Review & Learning Protocol

Mira **never approves her own work** (Safeguard 6). Every design passes an independent reviewer (different model/context from the builder, zero shared reasoning history) before reaching the owner.

## 1. Safeguard 5 — Prevent False Completion (6 Observable Evidence Pillars)

Never claim a build is complete from code inspection or unit tests alone. Every finished delivery MUST lock **all 6 observable evidence pillars** — **missing verification in any single pillar blocks completion**:

| Pillar | Observable Proof Required |
| --- | --- |
| **1. Rendered desktop & mobile screens (light & dark)** | Inspect actual rendered screenshots across `320px`, `390-first`, `390`, `1440-first`, `1440`, and `1440-stripped` in both light and dark themes (where supported), plus `90%`/`110%` browser zoom, `200%` text zoom, and `4x` SVG zoom. |
| **2. Working interactions (no placebo controls)** | Run the placebo-control tests below. Record the actual state change and recovery result for each control. |
| **3. Accessibility & real rendered keyboard focus visibility** | Verify measured contrast (`>= 4.5:1` normal text, `>= 3.0:1` large text and interactive control edges), full Tab/Shift+Tab/Enter/Escape keyboard navigation, visible `:focus-visible` ring (`0ms`, never clipped behind sticky headers, focus returned when dialogs close), and `prefers-reduced-motion: reduce`. |
| **4. Verified factual content** | Cross-check every visible claim, price, hour, address, photo, and capability against dated primary sources in `job.json` (zero fabricated quotes, ratings, metrics, or stock images passed off as real venue proof). |
| **5. Visual consistency (`DESIGN.md`/tokens + zero slop tells)** | Confirm rendered output matches `DESIGN.md` and 3-tier OKLCH `tokens.css`/`tokens.json`, passes `lint-copy`, contains zero 1st/2nd-gen AI slop tells (`03_create/craft.md` §6), and holds a valid SHA-256 hash-bound `verify --browser --receipt`. |
| **6. Independent design critique** | Record a blind A-before-B cold `390-first` read BEFORE `mira.mjs verify` JSON, an unlabelled A/B comparison beside real published category leaders, an `Observation / Problem / Fix` table, and a Locked `Keep` selector list by a reviewer with zero shared builder history. |

## 2. Existing probe and tally jobs

Older jobs and any submitted probe still require `check-tally`. Give a fresh reviewer from another model family only the `director-packet` and probe. Match its path, record the visible defects and apply the [shared rules](../directors/CONTEXT.md#tally-rules). Honor every rejection and restart cap. Keep this reviewer separate from final approval. New jobs use the matched card on real drafts. For v6 Light work, record `review.modelFamily` and check that it differs from `creation.authorModelFamily`. Verify any static-only exception against the actual task.

## 2b. Stage 6 Final Slop & Divergence Gate (`check-final-gate`)

On `Heavy` jobs, after Stage 5 creates 1–3 isolated comps, run a **fresh Stage 6 judge** before full-building the winner:
1. Give a fresh judge from a different model family only `final-gate-packet` and the renders. Exclude the builder and anyone who contributed fixes.
2. Use [paired judging](../directors/CONTEXT.md#stage-6--paired-judging). Keep the receipt target and both original PNGs in each passing direction's `renderPaths`. Verify `proofPath`, both web color schemes and `prescanPassed`. Inspect the actual mobile and desktop views. A private judge test is optional for v6.
3. **32x32 wireframe divergence & never pad to 3:** Passing slots must use distinct archetypes, retain every Stage 4 `KEEP` item in `retainedKeeps`, stay at or under **70%** 32x32 structural overlap, and stay within `maxPolishRetries` (max `2`). Failed slots are dropped honestly with `droppedReason` — never pad back to 3.
4. **15-second Pick-or-Blend selection:** Record `finalGate.selection` (`by: "user"` or `"owner"`, `mode: "pick"` or `"blend"`, passing `selectedIds`, `userWords`, and `blendNotes` for blends) before full-building only the chosen winner.

Run `node _tools/mira.mjs check-final-gate <private-job.json> --require-paired-views` before selection. After the owner chooses, run `node _tools/mira.mjs check-final-gate <private-job.json> --require-selection --require-paired-views` before full build.

**Mandatory Stage 6.5 Winner Polish** (`Tweak` is exempt). The builder runs `node _tools/mira.mjs polish-packet <private-job.json> [--out <file>]` on the built winner and checks both renders against the [7-point craft checklist in §5](../03_create/craft.md). Require fresh captures and SHA-256 proof for edits, with at most two passes and `creation.polish.artifactPath` set to one of `creation.targetFiles`. Require `node _tools/mira.mjs check-polish <private-job.json>` and final `check-creation --require-polish` to pass before `check-review`. Keep the packet and results hidden from the independent reviewer until the §3 cold read is locked.

## 3. Blind A-before-B Critique (Cold First-Fold Before Verifier Output)

1. **Assessment A (Human/Visual Cold Read First):** Open ONLY the first-screen mobile render (`390-first.png`) with zero explanation and **BEFORE reading `mira.mjs verify` JSON output** (automated numbers must never anchor visual judgment).
2. Lock in writing before viewing any tool output or desktop file:
   - What is the **first thing seen**?
   - What is the **purpose / offer** of this business or tool?
   - What is the **obvious next action**?
   - For a place-based business: can a first-time visitor **picture the venue, recognize the entrance/atmosphere, and decide whether to go**?
   - For a tool/app: can the user perform the **primary job with one hand without accidental taps**?
   Have the coordinator enter the reviewer ID, `independentContext`, `cold390FirstChecked` and the three answers in `review`. While `verdict` is `pending` and `completedAt` is empty, run `node _tools/mira.mjs review-proof ../job.json`. Store the resulting JSON object in `review.proof`. Keep the brief and other files hidden from the reviewer until then. Changes to the answers, reviewer, author, brief, build files, captures or handoff invalidate the record. The digest records consistency and timing. It cannot authenticate a person or prove what they opened.
3. **Assessment B (Full Inspection + Tool Proof):** Only after locking Assessment A, inspect full mobile (`390.png`), narrow reflow (`320.png`), desktop (`1440-first.png`, `1440.png`), light & dark themes, the colour-stripped skeleton (`1440-stripped.png`), and run:
   ```bash
   node _tools/mira.mjs verify ../project/dist --browser --receipt ../proof.json
   ```

4. Fill `review.observations` with the task the chosen surface supports, an actual rendered value compared with its token, and the observed loading, empty, error, retry and done states. Give reproduction steps or explain an inapplicable state. For light, tweak or steered work, record the neighbouring sections compared and any differences in `scope`. Check the actual evidence for each observation. Once inspection ends, set `review.completedAt` to the current ISO timestamp and record the verdict.

## 4. Factual, Source & Honesty Verification

Verify every claim visible in the rendered pixels against the dated primary sources in `job.json`:
- **Zero fabricated facts:** No invented quotes, ratings, reviews, awards, equipment claims, walking times, opening hours, prices, or live-sync promises.
- **Conflict & gap honesty:** If primary sources conflicted (e.g., mismatched hours or prices), verify the screen withholds the unverified claim or presents an honest fallback.
- **Image truth:** Confirm real place photos actually show the current tenant/location (not stale Street View or generic stock passed off as real).

## 5. Technical, Accessibility, Zoom & Placebo-Control Break-Testing

Run automated and interactive break checks across all target widths:
- **Zero console/page errors** and zero horizontal overflow at `320px`, `390px`, `768px`, `1440px`, **`90%` / `110%` browser zoom**, and **`200%` text zoom**.
- **`4x` SVG check:** Inspect custom/inline SVG marks and icons zoomed at `4x` for clipped paths, jagged strokes, or collapsing counters.
- **Measured contrast (never rounded up):** `>= 4.5:1` normal text, `>= 3.0:1` large text and interactive control edges (including text over photos/scrims).
- **Keyboard & focus:** Full Tab/Shift+Tab/Enter/Escape walkthrough; real rendered `:focus-visible` ring (`0ms`) never hidden behind sticky headers; focus returns cleanly when dialogs close.
- **Tables on phones** — Compare the shortest and longest variant codes at 320px and 390px. Check padding on both sides at 200% zoom. Verify that urgency, row selection and the primary action remain distinct without colour. Sort by keyboard and confirm focus and selection stay with the right item.
- **Reduced motion:** `prefers-reduced-motion: reduce` preserves full content order and usability without trapping users behind scroll-triggered animations.
- **Regression scope** ? Compare the same states on the original and changed build. Separate existing failures from newly introduced ones. Sweep both sides of actual layout breakpoints with menus open. Repeat the main task after an interruption and a fresh session.
- **Bidirectional text** ? Pair Arabic copy with a Latin name and signed quantity. Switch reading direction at the same width. Check punctuation, signs, focus order and directional icons. Isolate inserted text where direction is unknown.
- **Assistive technology** ? Sample complete routes. Check custom widgets in the accessibility tree and walk the task with a screen reader. Verify landmark navigation, spoken names, state changes and live announcements. Mark untested criteria unknown. In nested overlays, Escape closes only the top layer.
- **Runtime** ? Reproduce slow actions with a trace. Check whether animation loops and observers return to baseline after repeated navigation. Keep real-user percentile data separate from lab traces. For continuous movement provide pause and a readable static state.
- **Interruptions** ? Reverse early and late, switch tabs rapidly, dismiss midway and re-grab a settling sheet. Check that the last action wins, closed layers stop intercepting clicks and a fast short flick differs from a paused release. Repeat with reduced motion. Remove stale completion waits and hidden start styles when cutting animation.
- **Layout shifts** ? Replay a cold load and the affected action before and after under identical throttling. Record when each target moved and its old and new bounds. Trace the first change upstream, including font swaps, hydration, late content and scroll lock. Check shifts after input separately from the [load diagnostic](../_tools/auditor.md). Reserve scrollbar space where scrollbars change layout. Preserve the visible item when prepending rows.
- **Mobile web** ? Test browser chrome expanding and collapsing, pinch zoom, copy selection, keyboard reach and nested scroll on a phone. Use stable viewport height for a full-height hero and dynamic height for an app shell. Check standalone mode if shipped.
- **Placebo-Control Testing:** Test every search input, filter, sort menu, save button, tab, and export control to verify it **mutates real UI/application state** — zero fake toast-only or dead placebo controls. Trigger bad input, empty/0-hit states, failed loads (must show retryable errors, never empty-state illusions), and destructive confirmations. For [Cancel and Undo](../cards/06.md#complex-flows-ai--key-niches), check that a cancelled request never reaches the recipient and an undone change restores the full prior record. For mobile/field tools, test offline/interruption/relaunch/duplicate-retry behavior.

## 6. Blind Benchmark, `Observation / Problem / Fix` & Locked `Keep` List

1. Place the unlabelled design beside real published category leaders (or a plain control) in randomized A/B order and ask:
   - **Which looks machine-made / AI-slop vs human-directed?**
   - **Would you deliver this to a real paying client today?**
2. Apply [the craft checks](../03_create/craft.md) to the final build. Open the main task, every changed product view and the source together. At 1x and 2x check material, lighting, cut edges and whether the same item is believable across views. Record what you saw in `review.observations.imagery`, including the state inspected or why no imagery applies. Reject unrequested changes of medium, missing views and unclear results. Explicitly answer `review.looksMachineMade` after inspection. Unresolved major or worse findings block delivery.
3. Record every finding in an **`Observation / Problem / Fix`** table (`pass` / `minor` / `major` / `critical`) — never average up a broken section.
4. Maintain a **Locked `Keep` Selector List** (3–5 working selectors/elements by class or ID) alongside `Fix` items so subsequent fix rounds never break what already works:

| Status | Observation | Problem | Fix (or Locked `Keep` Selector) |
| --- | --- | --- | --- |
| `keep` | `.hero-visit-card` shows entrance photo + hours clearly at `390px` | — | **Keep untouched** across polish passes |
| `major` | Clicking "Filter" pops toast with unchanged row count | Placebo control does not filter state | Bind filter predicate to rendered list + empty state |

## 7. Failure Routing (Never Patch Slop)

| Failure type | Mandatory route |
| --- | --- |
| Missing primary research, wrong/conflicting facts, stock used as place proof | Return to `02_direction/` — re-verify evidence before touching layout. |
| Slop verdict, generic/machine-made look, repeated skeleton, or multiple patch rounds | **Restart at `03_create/` Step 2** with three fresh directions — do NOT polish a broken direction. |
| Isolated contrast, keyboard, overflow, placebo, or state bug on a strong direction | Fix surgically in `03_create/`, add a failing RED test first, prove GREEN, and re-verify `Keep` selectors + `--receipt`. |
| Missing verification in any of the 6 pillars, unresolved critical/blocking finding, or expired `--receipt` hash | **Verdict = `fail`.** Cannot claim completion or show as ready. |

Record `review.independentContext`, `keyboardChecked` and the four `zoom` checks (`browser90`, `browser110`, `text200`, `svg4x`) as true only after verification. List 3–5 distinct visible `.class` or `#id` values in `review.keepSelectors`. Each `review.findings` row needs `severity`, `observation`, `problem` and `fix`. For a clean review, document a pass row with what worked. Only `resolved: true` closes a critical or blocker finding.

Run the review gate to enforce independence, valid browser receipt, all 6 observable pillars, and zero unresolved blockers:
```bash
node _tools/mira.mjs check-review <path-to-private-job.json>
```

## 8. Presenting to the Owner & Safeguard 7 — Continuous Learning Loop

When `verify --browser --receipt` and `check-review` pass, present the finished work in systematic order:
1. **Finished screens first** (lead with desktop + mobile rendered screens).
2. **Logo & mark proof** (2-word concept, 1-color black proof at `16px`/`32px`).
3. **Scenarios** (where the mark/design sits across real surfaces and viewports).
4. **Derived visual system** (palette from real world, font blend, photography, motion, and `DESIGN.md`).
5. **Built next + cuts** (supporting screens in journey order and noisy elements removed via `whatWasRemoved`).
6. **Proof & honest limits** (what passed across all 6 pillars, `mira.mjs verify` receipt, and any real-world gaps still needing owner confirmation).

### Safeguard 7 — Continuous Learning Loop, Owner Calibration & Telemetry

Send verified failures and owner corrections through the [learning loop](../05_learning/CONTEXT.md). Record the failing example and the independent result. Run [both ledger checks](../05_learning/CONTEXT.md#check) before closing a correction. A review verdict alone never authorizes owner calibration, decoy storage or niche promotion.
