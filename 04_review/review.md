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

## 2. Field Director Tally (`check-tally`, Pre-Branch Audit)

On `Heavy` and `Light` jobs (skipped on `Tweak`), run a **blind Field Director tally** ([directors/CONTEXT.md](../directors/CONTEXT.md)) on the Stage 3 disposable probe before Stage 5 builds the three isolated directions:
1. **Blind context firewall:** Generate the audit input with `node _tools/mira.mjs director-packet <private-job.json> --out <outside-packet.json>`. The Field Director runs in a fresh context on a **different model family** from `creation.authorModelFamily`, receiving only the probe renders, Stage 2 benchmark packet, 1 matched medium director card, and `director.overlay` (zero chat history or builder excuses).
2. **Silent pre-scan, then blind cold read + canary line-up:** Run deterministic checks (`verify`, `lint-copy`, banned fonts, or raster bounds) before visual judging — keep tool scores hidden during the cold read. Build a shuffled blind line-up outside the repo from an external private decoy pool (`decoy-add` / `decoy-list`) via `node _tools/mira.mjs canary-prepare --decoy-dir <dir> --out <new-dir> [--medium <id>] [--niche "<text>"] [--decoy-count 1] [--leader <img1>] [--seed <str>] <candidate1> [candidate2 ...]` (creates `key.json`, `judge/ballot.json`, and metadata-stripped PNG slots), then anti-tamper grade the ballot with `node _tools/mira.mjs canary-grade <run-dir>`. Optional `canaryRunDir` can be wired into `director.tally`. If the Director passes any decoy (`canaryPassedDecoy: true`), the tally is void and must rerun on a different model. Slop images and decoy pools NEVER enter the Mira repo.
3. **Three concrete AI tells & probe binding:** Record `director.tally.probePath` matching the audited `director.probe.path` (stale or missing `probePath` fails `check-tally`), plus at least three distinct visible things that read as AI-made (`director.tally.aiTells`; boilerplate like `"none"` or `"no AI tells found"` fails).
4. **Structured `keep / fix / kill` tally:**
   - `keep` locks only `fact`, `asset`, `proof_order`, or `constraint` — never layout geometry (`locksLayout` must stay false).
   - `fix` names a visible defect (`locus`), `evidence`, and observable `check`.
   - `kill` records a `slop_ban` carried into all three Stage 5 directions, or `restart_probe` (capped by `director.probe.maxRestarts`, default `1`; hitting the cap escalates to the human).
5. **Conflict-of-interest separation:** A Field Director who contributes Stage 4 fixes/bans never acts as the sole final approver. Final sign-off still requires the fresh `check-review` pass below.

**Stage 4 Field Director — Anti-Sterilization Principle.** Reserve `kill` for genuine AI slop. Use `fix` when a specific change can restore the hierarchy without stripping the design of its visual authority.

- **Operate** — Unify competing alerts into one urgency signal distinct from selection. Keep the colored command shell and check that the urgent row still stands out. Avoid a grey or white wash across the UI.
- **Persuade / Experience** — Refine type hierarchy and mobile reading order. Keep the opening thesis, specimen and breathing room visible ahead of secondary detail.
- **Print** — Rebalance the composition and improve text contrast while retaining authentic subject artwork. Recheck the thumbnail and read the lineup and address at full size.

Run `node _tools/mira.mjs check-tally <private-job.json>` before leaving Stage 4.

## 2b. Stage 6 Final Slop & Divergence Gate (`check-final-gate`)

On `Heavy` jobs, after Stage 5 creates 1–3 isolated comps, run a **fresh Stage 6 judge** before full-building the winner:
1. **3-way independence:** Build a blind packet with `node _tools/mira.mjs final-gate-packet <private-job.json> --out <outside-packet.json>`. The Stage 6 judge must be separate from BOTH `creation.author` (and `authorModelFamily`) AND `director.tally.reviewer` (the Stage 4 co-fixer).
2. **Canary decoy, pre-scan & receipt integrity:**
   - **Paired Stage 6 canary sheets.** Keep absolute paths to both source PNGs and the receipt target in each passing direction's `renderPaths`. The gate needs that original PNG pair for every passing direction; a composed sheet is for presentation only and never replaces them. DOM receipts must cover both color schemes. Run `node _tools/mira.mjs compose-sheet <left.png> <right.png> --out <sheet.png>` for every candidate. Place 390px mobile on the left and 1440px desktop on the right (`[390 | 1440]`). For artwork, pair the thumbnail with the full-resolution render (`[390 | native]`).
   - Pass the sheets to `canary-prepare` with matching decoy sheets and the same format for any leaders so the layout cannot reveal the candidate. Read the left side first for mobile order, collisions and urgency, then inspect the right side for balance and detail. Never grade from desktop alone. Run `canary-grade` after the vote.
   - Record `canaryChecked: true`, `canaryPassedDecoy: false`, `prescanPassed: true` per passing slot, and valid `proofPath` receipts (`verify` or `verify-print`). Optional `canaryRunDir` from `canary-prepare` / `canary-grade` can be wired into `finalGate` for anti-tamper grading; any decoy passing (`canaryPassedDecoy: true`) fails the gate.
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
- **Placebo-Control Testing:** Test every search input, filter, sort menu, save button, tab, and export control to verify it **mutates real UI/application state** — zero fake toast-only or dead placebo controls. Trigger bad input, empty/0-hit states, failed loads (must show retryable errors, never empty-state illusions), and destructive confirmations. For [Cancel and Undo](../cards/06.md#complex-flows-ai--key-niches), check that a cancelled request never reaches the recipient and an undone change restores the full prior record. For mobile/field tools, test offline/interruption/relaunch/duplicate-retry behavior.

## 6. Blind Benchmark, `Observation / Problem / Fix` & Locked `Keep` List

1. Place the unlabelled design beside real published category leaders (or a plain control) in randomized A/B order and ask:
   - **Which looks machine-made / AI-slop vs human-directed?**
   - **Would you deliver this to a real paying client today?**
2. Check against every item in the non-negotiable slop ban list (`03_create/craft.md` §6).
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
Every failure, blind-review miss, or owner correction enters the continuous learning stage in [05_learning/CONTEXT.md](../05_learning/CONTEXT.md):
`Correction -> Root cause -> General principle -> Implementation -> Regression test -> Independent verification -> Permanent lesson`

- **Declared owner attestation (`by: "owner"` / `--by owner`):** Recording `by: "owner"` or passing `--by owner` is a **declared owner attestation** recorded **only on the owner's explicit instruction** — not an authenticated identity check, and the flag does not physically stop a model from running the CLI. Only explicit owner verdicts may enter [calibration.json](../05_learning/calibration.json), add images to an external decoy pool, promote a permanent taste rule, or promote a niche file to `directors/niches/<slug>.md`; models and reviewers must never pass `--by owner`, write `by: "owner"`, or self-promote on their own initiative.
- **Log owner verdicts cleanly:** Append `pick`, `blend`, `reject_slop`, or `reject_other` verdicts with `calibrate-log <entry.json> [--calibration <path>] [--ledger <path>]`. Entries must contain zero local paths, zero emails/phones/addresses, and zero image filenames or slop assets in the repo (`reject_slop` requires `imageSha256`).
- **External private decoy pool (never in repo):** When the owner rejects a screen as slop, add the screenshot outside the repo via `decoy-add <image> --decoy-dir <dir> --id <slug> --medium <id> --niche "<text>" --reason "<text>" --by owner [--tags a,b] [--force]` (strips PNG metadata chunks and emits a clean `calibrationTemplate`); verify SHA-256 byte integrity with `decoy-list --decoy-dir <dir> [--medium <id>] [--niche "<text>"]`. Slop images and decoy pools NEVER enter the Mira repo.
- **Agreement telemetry & niche promotion:** Track judge and Field Director agreement rates vs. owner verdicts, slop false-pass rates, and drift alerts with `calibration-stats`, and promote verified `director.overlay` rules additively to `directors/niches/<slug>.md` with `promote-niche` (only on explicit owner instruction):
  ```bash
  node _tools/mira.mjs check-learning
  node _tools/mira.mjs check-calibration
  node _tools/mira.mjs calibration-stats --min-samples 3 --threshold 0.60
  node _tools/mira.mjs promote-niche ../mira-job.json --slug <slug> --by owner --ledger-id <L-XX> [--calibration-id <CAL-XX>] --dry-run
  ```
  Run `check-learning` and `check-calibration` before closing any correction or post-mortem cycle.
