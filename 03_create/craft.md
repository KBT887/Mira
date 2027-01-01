# Creation Craft — From Verified Direction to Buildable Screens

Start from the checked direction. Heavy jobs from v5 also need [checked concepts](../02_direction/method.md#6-three-independent-concepts). Light and Tweak preserve working layout and behavior.

## 1. Logo & Identity (When Creating or Refreshing a Brand)

Preserve the supplied identity unless the owner requests a rebrand. Each Heavy designer tests a new mark within their own idea. Repeat the proof on the owner's pick or blend.

- Start with objects, lettering and customs specific to the subject. Discard the first category cliché. Test whether a symbol adds recognition beyond the name alone. Check live `.com`, `.ca`, `.org` and `.app` availability before proposing names.
- Draw in pure 1-color black. Inspect at 16px, 24–32px and 400px. Can someone redraw the distinguishing feature from memory? Check counters and stroke durability. Record the 16px and 32px checks in `creation.logo`.
- Try at least 3 scenarios, including light, dark, phone and a real object or sign where applicable. Test the required horizontal, stacked and compact SVG lockups in use. Carry the mark's character into type, spacing, color and movement.

## 2. Safeguard 4 — Challenge the creative direction

If the current step requires a probe, record `director.probe.path`, issue `director-packet` and pass [the tally](../04_review/review.md#2-existing-probe-and-tally-jobs). Honor existing probe verdicts. New jobs go straight to the work.

For Heavy work, continue each checked idea in isolation. Give each builder only their own proposal, verified constraints and relevant facts. Make 3 real first screens or static compositions. From v9 each builder develops `concept.composition` in the real render. Carry its framing, type and space through use, owner selection, any blend and polish. Fix usability problems inside that art direction and keep legitimate familiar controls.

From v11 exercise the hardest choice in every interactive draft before selection. Put the opening PNGs first in `renderPaths`, then add the changed view and set that direction’s `decisionPath` to its absolute path. Match the mobile opening dimensions (320px wide for native). Keep the framing fixed so the consequence is easy to see. For a fixed screen with no alternate state, explain why in `staticReason` (20+ characters) instead. Print artwork keeps its two existing views.

**Test the idea under pressure.** Use a detail of the subject to help someone decide. Tide times can order ferry departures, explain a cancellation and appear on the boarding pass. Voice parts can organize a choir’s files and reveal a missing alto. Cover the name. Try real content through the hardest step and check the result. Record each rough’s `weakness` (10+ characters). Say who loses what and where.

**Compare what changes.** In `creation.roughs` describe each draft's `entryPoint`, `sequence`, `unitOfInteraction`, `divisionOfLabour` and `commitmentPoint` (adapted from `Owl-Listener/designer-skills`). For static work use reading path, inference and memory. Describe `archetype` after seeing the work.

Strip color, custom type and photography. Compare the 3 layouts to each other and past work. Save each distinct 390px PNG at an absolute `skeletonPath`. Record `skeleton` and `greySkeletonChecked`. Run `node _tools/mira.mjs check-divergence <private-job.json>`. The 32x32 overlap limit is 70%. Redraw a repeated structure or journey even if the pixels pass.

If testing variants within one direction, replay with identical data and surroundings outside the shipping build. Integrate only the chosen behavior.

**Wait for [blind judging and the owner's choice](../04_review/review.md#2b-stage-6-final-slop--divergence-gate-check-final-gate).** Build only that choice. For a blend, keep one identity, hierarchy and set of facts. Use the owner's `blendNotes` to adapt each borrowed strength to that base. Check the interaction against the winning assets first. A detail view needs real detail. Source the missing view or flag the gap.

Compare the blend with its source drafts at the same size and decision. Check that the distinctive idea survives, key values are easy to compare and people can correct a choice without losing their work. For interactive work, replay an edit and recovery on the smallest supported screen. Record the result with the polish evidence.

Set `creation.directionChallenge.chosenRough` to a selected rough's name. Explain `whyItWinsAgainstObjectives` (15+ characters) against the other drafts and the strongest rival. Keep a cut step, label or section if deciding gets easier and evidence survives. List at least 1 concrete simplification in `whatWasRemoved` (5+ characters).

## 3. Universal UI, Typography, Color & Media Craft

Use the relevant lessons from `node _tools/mira.mjs select --stage create --industry <industry> --topics layout,typography,color,imagery,interaction,motion,accessibility`.

### Check the composition against its purpose

- **Persuade**. On a phone, can someone recognize the offer, judge it and act? Test whether the most persuasive evidence arrives in time.
- **Operate**. Distinguish selection from urgency even without color. Show each status once. Enable Undo only for reversible actions.
- **Read**. Time a real lookup. Keep the value, unit and qualifying detail together.
- **Experience**. Try the moment without motion. Keep effects that reveal a relationship or change how the subject feels.
- **Print**. Test recognition at thumbnail size and essential details at native scale.

### Layout & Hierarchy

Design for 320px reflow, 390px handheld use, 768px and 1440px separately. Blurred and colorless, order must still read. Let content set grouping and rhythm. Size boxes to content, align actions to gutters and test group gaps at least 2x inner spacing where separation is unclear. For concentric corners add inset and border width to the inner radius. Use one clear elevation cue.

### Niche Typography, Contemporary Era & Multi-Font Canvas Blending

Start with identity, niche leaders, the owner's library and shipped work. Set the same difficult passage in candidate faces. Which belongs to this subject and still reads under pressure? Try long names, local scripts and diacritics, prices, times, `esca`, `Il1`, `0O` and `dbqp`. Check fallback fonts and real breaks on both widths.

Give each of 1–3 families a distinct job. Pair voices through shared letterforms or purposeful contrast. Match apparent x-height (`size-adjust` or 1–2px optical adjustment). Tune weight and spacing on the real words. Use tabular numerals for comparisons. Check `text-wrap: balance` on short headlines.

Keep mobile body and inputs at least 16px. Test 45–75ch desktop measure, 1.45–1.6 body line-height and 1.0–1.15 display against the script and actual text. Keep small labels in normal case at 0 tracking.

### Color, Contrast & Real Photography

Sample actual materials, packaging, light and brand colors. Check what the palette communicates when the image changes. Measure without rounding up in every supported theme, including over the brightest and darkest photo crops. Require at least 4.5:1 for normal text and 3.0:1 for large text, controls and focus indicators.

**Where realism matters, source real high-resolution photographs first.** Show the actual place, food, craft or product. Plan each requested view before layout. If a shot is missing, obtain it, simplify the view honestly or disclose the gap. A synthetic stand-in requires an explicit brief or owner permission, even for a fictional shop. Never use it as documentary proof.

Keep one medium and art direction from selection through completion. Place each source on its final backgrounds and view both widths at 1x and 2x. Hunt for box edges, halos, colour fringes, stray sprite neighbours, clipped tops, soft enlargement, bands short of an edge and whole/detail mismatches. Mark each flaw on the capture, repair its asset or layout cause, then recapture. A believable bicycle cannot excuse an invented gear hub.

### Interactions, Motion & Platform Craft

- Test hover on fine pointers, focus, active, loading, empty, error, retry and done. Switch views and change a choice. Measure whether the next control moves. Keep the facts needed to compare or undo a choice in view, such as unit price alongside quantity. Show what failed and how to recover. Check [destructive actions](../cards/06.md#complex-flows-ai--key-niches) and `prefers-reduced-motion`.
- Aim for 44x44px touch targets with safe spacing. Check the 24x24px minimum. Make `:focus-visible` immediate (0ms), visible at 2px and legible in forced colors.
- Test 0ms for frequent keyboard navigation, 150–200ms for brief feedback, 200–280ms for dialogs and under 450ms for large sheets. Shorten anything that makes a repeat user wait.
- Follow the platform. Test iOS safe areas, Dynamic Type and detents, Android predictive back and Material motion. For interactive 3D verify that depth earns the GPU cost. Cap `dpr` at 2, check lighting and tone mapping, and dispose of resources.

### Component changes

Use the real component and supported options in narrow and wide containers. Test minimal and long content, pending, failed and permission-limited states. Check detached instances, local overrides and unbound variables before adding variants.

Identify who controls the value, what persists and how conflicting input resolves. Let people inspect, correct and revoke retained AI preferences and permissions. Check glyphs and labels separately. Preserve accessible names, whole translations and connected scripts through changes.

### Coordinated motion

Move related elements together. Stagger only to explain order. Derive related effects from shared progress, cancel queued entrances on reversal and remove departing controls from the tab order. Discard velocity after a pause. Honor a reverse flick. Show timed holds linearly and reset on early release or exit.

Update one notification per job through completion or failure. Pause expiry during interaction and in hidden tabs. Keep actions keyboard accessible. In Expo or React Native use native stacks and sheets, continuous gestures on the UI thread and a single committed update. In SwiftUI discard stale async results when the view or input changes.

### Apple-style web surfaces

For this direction, test system type and relative spacing with enlarged text. With [floating chrome](../cards/03.md#liquid-glass-type-color), tune separation to the material underneath. Check labels over the lightest and darkest frames. Dim blocked tasks while keeping parallel inspectors usable. Avoid drifting backgrounds and flashes. Verify [access preferences](../cards/03.md#haptics--access).

## 4. Per-Project `DESIGN.md` & 3-Tier OKLCH Token Handoff

Use [the palette and export guide](../_tools/TOKENS.md) to emit `DESIGN.md`, `tokens.css` and `tokens.json` together. Include primitive, semantic and component OKLCH DTCG tiers, reasons for omissions and applicable `@components/*.html` references. Use these files for subsequent screens.

## 5. Scoped Post-Build Steering Modes *(from `pbakaus/impeccable`)*

Keep changes inside the requested area and approved tokens. Compare neighboring sections before and after.

- `bolder` strengthens the requested focal moment.
- `quieter` reduces competition from surrounding weight, saturation or motion while preserving contrast.
- `distill` removes wrappers, duplicate labels, unnecessary steps and dead variants.
- `polish` fixes in order of impact. Start with blocked tasks and data loss, then missing states, hierarchy or token drift, alignment and motion, then dead code.

### Mandatory Stage 6.5 Winner Visual Polish Loop

Tweaks omit `creation.polish` and `--require-polish`. For Heavy work pass `check-final-gate <private-job.json> --require-selection --require-paired-views` and build the owner's choice. For Light work inspect the actual repair.

From v10 compare the selected [first impressions](../04_review/review.md#2b-stage-6-final-slop--divergence-gate-check-final-gate) in `polish-packet` with the finished result. Start with the existing forms and type. Put an action word on the target, move deciding facts beside it or remove a competing step. For static work, make the message or comparison legible in place. Check that the defining feature still leads at the smallest size.

1. Set `creation.polish.artifactPath` to a built file in `creation.targetFiles`. Save `beforeArtifactSha256` and two source PNGs in `beforeRenderPaths`. Pair 390px and 1440px for web, 320px and 390px for native, or full artwork and a 390px thumbnail for raster. Run `node _tools/mira.mjs polish-packet <private-job.json> [--out <file>]`.
2. Open both renders. Apply the 7 packet checks. Exercise the main task and compare the opening, changed state and every alternate product view against the source at 1x and 2x. Check the same item, medium, lighting and material throughout.
3. For v6+ web, capture the decisive state as a fresh `390-task` PNG. From v8, add `1440-task` in the same state. Always inspect distinct `390-first` and `1440-first` openings per theme in v8. Use exact widths and at least 240px height under `creation.screenshots.light` and, unless `creation.darkModeSupported` is false, `.dark`. List these views in `creation.polish.inspectedViews`. Task images must differ from ordinary views, drafts and pre-edit renders. A static pick or repair with no alternate state may omit only the task views with a `staticReason` (20+ characters). A blend always shows the combined detail.
4. Record each defect's `checkId`, `viewport`, `observation`, `fixApplied` and `verified` in `defectsFound`. Recapture and inspect affected views. Record absolute final PNG paths in `inspectedViews` and mark only verified checklist IDs true. Save the final `afterArtifactSha256` even on a clean pass. Fixes require a changed hash and a visibly changed render. If clean, leave `defectsFound` empty and describe both renders in `cleanEvidence` (24+ characters).
5. Record `passesUsed` (1–2), confirm `keepsPreserved` and set `verdict` to `pass` only when clear. Run `node _tools/mira.mjs check-polish <private-job.json>`. Stop and escalate [remaining failures](../04_review/review.md#7-failure-routing-never-patch-slop) at the cap.

## 6. Non-Negotiable Slop Bans (Owner Rules & 2nd-Gen Tells)

Inspect each `creation.slopFlags` entry and record its boolean. Mark `verified` only after checking the work. Reject these defaults.

- Tracked uppercase eyebrows (over 0.03em), decorative section numbers, empty status pills or pulsing dots.
- Side stripes on rounded cards, interchangeable icon grids, stock purple gradients, gratuitous glass or glow, and the flat block with giant headline and thin list.
- Arbitrary props and colors, fake precision, invented testimonials, filler claims, decorative punctuation and internal paths or code jargon on customer screens.

If changing the logo makes the page fit a rival equally well, revisit the direction.

## 7. Handoff & Creation Gate

For web revisions save a passing browser baseline outside the build before editing. Recreate old receipts lacking 768px measurements. After editing use `node _tools/mira.mjs verify ../project/dist --browser --scheme both --baseline ../before.json --receipt ../proof.json`. Compare controls, labels, destinations, disabled states and neighbors. Explain intended changes. If the baseline fails, document failures and test affected behavior manually.

Record absolute paths for `creation.targetFiles`, `receiptPath`, `designMdPath`, `tokensCssPath`, `tokensJsonPath` and requested outputs with observed results. Record contrast, real interaction states including retry, reduced motion and zero measured overflow at 320, 390, 768 and 1440px.

Save separate PNGs at CSS pixel width in `creation.screenshots.light` and `.dark` for `320`, `390-first`, `390`, `1440-first`, `1440` and `1440-stripped`, plus §5 task proof when applicable. Set `creation.darkModeSupported` false only for a single light theme.

After polish, lint copy and generate fresh proof for the applicable medium. Web receipts cover the whole build and both color schemes. Keep receipts outside the target. For artwork use actual dimensions.

```bash
node _tools/mira.mjs lint-copy ../project/dist
node _tools/mira.mjs verify ../project/dist --browser --scheme both --receipt ../proof.json
node _tools/mira.mjs verify-print ../project/poster.html --width 1080 --height 1350 --job <private-job.json> --receipt ../print-proof.json
node _tools/mira.mjs check-creation <private-job.json> --require-polish
```

Omit `--require-polish` for Tweaks or legacy jobs where optional polish never started. Recheck `verify-receipt <receipt> <build> --agent` at handoff. Pass creation before [independent review](../04_review/CONTEXT.md).
