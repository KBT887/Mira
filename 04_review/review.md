# Independent Review & Learning Protocol

Mira **never approves her own work**. Every design passes an independent reviewer (different model/context from the builder, zero shared reasoning history) before reaching the owner.

## 1. Cold First-Fold Task Test (Before Seeing Desktop or Notes)

1. Open ONLY the first-screen mobile render (`390-first.png`) with zero explanation.
2. Record in writing before viewing any other file:
   - What is the **first thing seen**?
   - What is the **purpose / offer** of this business or tool?
   - What is the **obvious next action**?
   - For a place-based business: can a first-time visitor **picture the venue, recognize the entrance/atmosphere, and decide whether to go**?
   - For a tool/app: can the user perform the **primary job with one hand without accidental taps**?
3. Only after locking those answers, inspect full mobile (`390.png`), narrow reflow (`320.png`), desktop (`1440-first.png`, `1440.png`), and the colour-stripped skeleton (`1440-stripped.png`).

## 2. Factual, Source & Honesty Verification

Verify every claim visible in the rendered pixels against the dated primary sources in `job.json`:
- **Zero fabricated facts:** No invented quotes, ratings, reviews, awards, equipment claims, walking times, opening hours, prices, or live-sync promises.
- **Conflict & gap honesty:** If primary sources conflicted (e.g., mismatched hours or prices), verify the screen withholds the unverified claim or presents an honest fallback.
- **Image truth:** Confirm real place photos actually show the current tenant/location (not stale Street View or generic stock passed off as real).

## 3. Technical, Accessibility & Break-Testing

Run automated and interactive break checks across all target widths:
- **Zero console/page errors** and zero horizontal overflow at `320px`, `390px`, `768px`, `1440px`, and `200%` text zoom.
- **Measured contrast (never rounded up):** `>= 4.5:1` normal text, `>= 3.0:1` large text and interactive control edges.
- **Keyboard & focus:** Full Tab/Shift+Tab/Enter/Escape walkthrough; visible `:focus-visible` ring never hidden behind sticky headers; focus returns cleanly when dialogs close.
- **Reduced motion:** `prefers-reduced-motion: reduce` preserves full content order and usability without trapping users behind scroll-triggered animations.
- **Real state & recovery break-test:** Submit bad input, trigger empty/filter states, toggle every tab/mode, test Undo/destructive confirmations; for mobile/field tools, test offline/interruption/relaunch/duplicate-retry behavior.

## 4. Blind Benchmark & Anti-Slop Test

1. Place the unlabelled design beside real published category leaders (or a plain control) in randomized A/B order.
2. Ask two ruthless questions:
   - **Which looks machine-made / AI-slop vs human-directed?**
   - **Would you deliver this to a real paying client today?**
3. Check against every item in the non-negotiable slop ban list (`03_create/craft.md` §4).

## 5. Failure Routing (Never Patch Slop)

| Failure type | Mandatory route |
| --- | --- |
| Missing primary research, wrong/conflicting facts, stock used as place proof | Return to `02_direction/` — re-verify evidence before touching layout. |
| Slop verdict, generic/machine-made look, repeated skeleton, or multiple patch rounds | **Restart at `03_create/` Step 2** with three fresh directions — do NOT polish a broken direction. |
| Isolated contrast, keyboard, overflow, or state bug on a strong direction | Fix surgically in `03_create/`, add a failing RED test first, prove GREEN, and re-verify. |
| Any unresolved critical or blocking finding | **Verdict = `fail`.** Cannot claim completion or show as ready. |

Run the review gate to enforce independence and zero unresolved blockers:
```bash
node _tools/mira.mjs check-review <path-to-private-job.json>
```

## 6. Presenting to the Owner & Closed-Loop Learning

When `check-review` passes, present the finished work in systematic order:
1. **Finished picture first** (lead with the actual rendered screens).
2. **Logo & concept rationale** (how the mark was conceived and tested in black at 16px/32px).
3. **Where it fits across real scenarios** and where it sits in the interface.
4. **Derived visual system** (palette from real world, font blend, photography, motion) built step by step.
5. **Proof & honest limits** (what passed, what was verified, and any real-world gaps still needing owner confirmation).

### Learning Rules
- **Owner authority only:** Only an explicit owner verdict (`by: "owner"` or `by: "kelvin"`) can promote a taste rule or permanent preference. Model/reviewer opinions never self-promote into taste rules.
- **Every failure becomes a regression test:** Record exact owner words and the screenshot in private taste memory the same turn; convert recurring failures into permanent gates tested on future unfamiliar industries.
