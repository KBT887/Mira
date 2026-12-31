# Creation Craft — From Verified Direction to Buildable Screens

Heavy jobs must pass `check-direction` with zero blocking gaps. For v5, also pass [check-concepts](../02_direction/method.md#6-three-independent-concepts) before the probe. Light and Tweak keep their scoped paths.

## 1. Logo & Identity (When Creating or Refreshing a Brand)

Keep the supplied identity unless a rebrand is requested. In v5 Heavy exploration each designer develops and tests any new mark within their own concept. Wait for the owner's pick or blend before finalizing the winning identity. Repeat the checks on the final mark.

1. **Direction Sheet first:** Anchor the mark in the verified Stage 0 place/culture/competitor truth and a concrete **Brand Noun List** (discard first-tier category cliches).
2. **Earn the symbol:** Decide deliberately between Wordmark, Monogram, Pictorial/Abstract Symbol, or Flexible System — a symbol must earn its place over pure typography.
3. **Prove in pure 1-color black first:** No gradients, shadows, glow, or effects until the silhouette reads cleanly at **16px** (favicon/tab), **24–32px** (nav bar), and **400px** (hero/signage), passes the **doodle/memory test** (Haviv: Appropriate -> Distinctive -> Simple), and maintains thick-line durability (Draplin).
4. **Stress-test across real scenarios:** Ship an inline `currentColor` SVG lockup family (primary horizontal, stacked, compact/icon) verified on dark, light, phone screen, and at least one real-world object/signage scenario.
5. **Derive the visual system from the mark & photography:** Palette, typography, grid rhythm, and motion verb flow naturally from the mark and verified world photography — never bolted on afterward.

## 2. Safeguard 4 — Challenge Your Own Creative Direction (Diagnostic Probe, Anchor-Break & Three Distinct Directions)

For `Heavy` triage builds, avoid turning one early draft into three paint-swaps:
1. **Disposable Diagnostic Probe (`director.probe.path`):** Build **one fast first-screen or poster comp** strictly to expose niche slop and hierarchy flaws. Do not build full secondary pages yet. Hand it through `director-packet` to the Field Director ([directors/CONTEXT.md](../directors/CONTEXT.md)).
2. **After `check-tally` passes, discard the probe.** Each v5 Stage 5 worker continues only its own thesis and concept with checked requirements, factual `KEEP` items and `KILL` bans. Withhold the probe, its code, other directions and the full job. Earlier jobs keep the Stage 2 benchmark handoff.
3. **Three isolated rough/comp directions:** Produce **three distinct first screens or poster comps in separate, isolated contexts** before full-building the winner:
   - **Interactive (Web/App) — 5 Behavioural Divergence Axes** *(from `Owl-Listener/designer-skills`)*:
     1. **Sequence:** Order in which information, proof, and action appear.
     2. **Unit of interaction:** Full-item focus, side-by-side comparison, step-by-step flow, or live canvas.
     3. **Division of labour:** What the page/system auto-fills or calculates vs. what the user configures.
     4. **Entry point:** Door/place first, direct tool/search first, live sample first, or narrative problem first.
     5. **Commitment point:** Where the user commits (browse -> reserve, test -> save, configure -> checkout).
   - **Static visual (flyer, poster, deck, brand).** Compare what draws the eye, how the story unfolds and what the viewer remembers. In v5 describe each resulting `archetype` after the work exists. Never assign a layout to a slot in advance.

When testing an interaction **within one direction**, compare working variants outside the shipping build with the same data, tokens and surrounding UI. Switch instantly and replay from the same state. Keep comparison shortcuts out of editable controls. Test each variant, then integrate only the chosen behavior without importing the comparison harness.

Strip color, custom fonts and photography. Save a 390px-wide PNG of each rough and record its absolute `skeletonPath` in `creation.roughs`. The gate rejects duplicate PNG content, and `node _tools/mira.mjs check-divergence <private-job.json>` decodes each PNG in pure Node to reject color/theme-swapped clones exceeding **70%** 32x32 structural wireframe overlap alongside distinct archetypes and Stage 4 `KEEP` retention. Compare the layouts visually as well.
- **Hard rule:** Two concepts with the same user steps in the same order or the same layout skeleton are **ONE direction** — kill one and redraw from a different structural and behavioural thesis.
- **Mandatory self-challenge (`weakness` per rough):** Every one of the 3 rough directions MUST record its own concrete **`weakness`** (how it breaks down, hides critical proof, slows a rushed visitor, or introduces friction). Never present three roughs as equally flawless.
- **15-second Pick-or-Blend Board.** After [blind paired judging](../directors/CONTEXT.md#stage-6--paired-judging), present only passing options side by side with **1-line Thesis**, **Best for** and **Biggest risk**. Record the owner's pick or blend before committing to a new identity. Build responsive pages, tokens and interactions **only for the selected winner**.
- **Mandatory selection & subtraction pass:** The winning choice MUST record both:
  - `whyItWinsAgainstObjectives` — specifically how it outperforms the other two against Safeguard 1's objectives and Safeguard 2's domain research, AND
  - **`whatWasRemoved`** — an explicit **subtraction pass** naming everything cut out (redundant cards, vanity widgets, decorative chrome, extra steps) so the chosen screen stays focused.
- Compare against past designs (never repeat the same skeleton twice in a row). Combine elements only when one unifying idea makes both clearer.

## 3. Universal UI, Typography, Color & Media Craft

Run `node _tools/mira.mjs select --stage create --industry <industry> --topics layout,typography,color,imagery,interaction,motion,accessibility` for verified master rules tied to this build.

### Commit color at page scale
- **Operate** — Give the workspace an authoritative colored command bar or shell. Reserve the alert color and a clear text cue for urgency. Mark selection separately, for example with a checkmark. Show each time and status once per row. Hide or disable `Undo` until a reversible action occurs.
- **Persuade / Experience** — Set a subject-specific specimen against a tactile ground and give it a committed field of color. Open with a one-sentence thesis, one primary CTA and a quieter secondary CTA. Leave generous whitespace around the specimen and move raw tables below the first fold. At 390px, keep the thesis, specimen and actions ahead of supporting detail.
- **Print** — Balance the visual weight of subject-authentic artwork across all four quadrants. Align the headline, lineup and venue details to one spine. Check the focal point at thumbnail size and read the full lineup and address at native scale.

### Layout & Hierarchy
- **One focal point per viewport**, at most one filled primary CTA per view; hierarchy must survive blur and grayscale checks.
- **Space groups first:** Outer gap between groups `>= 2x` inner gap within a group; boxes size cleanly to their content; for concentric corners use `outer radius = inner radius + inset + border width`. Align full-width actions with the content gutters.
- **Varied section rhythm:** Every section gets the layout its real content demands — never stack repeating identical card grids down the page.
- **Design viewports separately:** Craft **320px** (reflow), **390px** (mobile-first primary), and **1440px** (desktop) deliberately — mobile is never a squished desktop page.
- Give a raised surface one elevation cue. Choose a border or a soft offset shadow, never both.

### Niche Typography, Contemporary Era & Multi-Font Canvas Blending
- **Contemporary 2026 bar first:** Unless the brief explicitly asks for vintage, historical, or print-revival styling, anchor typography, surface depth, and control geometry in your live scraped niche leaders, Mobbin screens, and modern design library references — never slip into antique/Victorian serif-and-brass defaults from classic poster talks.
- Match typeface skeleton (Dynamic / Rational / Geometric) to the niche's world — never default to generic monocultures (`Inter + Roboto`, `Poppins + Montserrat`).
- Choose a refined display face for the subject and tune its weight, spacing and line breaks. Avoid blunt `Arial Black` or `Impact` defaults for editorial and print work. Use `text-wrap: balance` on short web headings and check the final breaks at both widths.
- Use stack-matched UI & motion libraries from `cards/14.md` (`shadcn`/`@react-bits`/`base-ui`/`motion`/`NumberFlow` on React; `transitions.dev`/vanilla `GSAP`/lean CSS-JS ports on plain HTML) rather than clunky hand-hacked widgets.
- Blend multiple fonts like a **map legend** (Hoefler): every voice owns one clear functional job (display/editorial, body/UI, tabular numerals/meta), unified either by shared skeleton or deliberate high contrast with optical x-height matching (`size-adjust` / `+-1-2px`).
- Enforce legibility minimums: `>= 16px` mobile body & inputs (prevents iOS auto-zoom), `45-75ch` desktop measure, body line-height `1.45-1.6`, display `1.0-1.15`, `font-variant-numeric: tabular-nums` on times/prices/tables, open-aperture check (`esca`, `Il1`, `0O`, `dbqp`).
- **Normal-case micro labels:** Keep group/meta labels normal-case or clean structural tags at `0` tracking — never spaced-out uppercase eyebrows.

### Color, Contrast & Real Photography
- Use OKLCH/HCT 60-30-10 discipline derived from verified subject photography and physical materials; dark-mode surfaces lighten as elevation rises.
- **Measured contrast (never rounded up):** `>= 4.5:1` for body/small text, `>= 3.0:1` for large text and UI boundaries/focus rings, verified in every supported theme.
- Never set dim grey text on dark or colored surfaces. Choose a light or dark ink that clears the measured threshold, including for secondary labels.
- When a pale image disappears into its background, add a thin neutral inner edge. Check the crop still reads in both themes.
- **Photography & atmosphere:** For hospitality, venues, food, craft, or physical products, real high-resolution photography (or explicitly labelled art-directed scenes when conceptual) is mandatory. Unify color temperature, pair with smooth multi-stop easing scrims (never flat muddy grey overlays) so overlaid type clears `>= 4.5:1`–`6:1`.

### Interactions, Motion & Platform Craft
- **Frequency-of-use speed law:** `0ms` on 100+/day keyboard/nav actions; `150-200ms` small UI feedback; `200-280ms` dialogs; `< 450ms` large sheets; `ease-out` / critically damped springs (never `ease-in`, never `scale(0)` entrances).
- **Tactile controls:** `:active` `scale(0.97)`, `@media (hover: hover) and (pointer: fine)` touch-safe hovers, `2px` visible `:focus-visible` outline (`0ms`, Forced Colours safe), `>= 44x44px` touch targets (`>= 24x24px` WCAG 2.2 minimum) with safe spacing.
- **Every interactive state real and tested:** hover, focus, active, loading (fixed button width, delayed spinner), empty, error (human fixable message), done, and [recovery and destructive actions](../cards/06.md#complex-flows-ai--key-niches). Respect `prefers-reduced-motion`.
- **Platform fidelity:** Native iOS (bottom-third Tab Bar 3–5 items, Safe Areas, detent sheets, Dynamic Type, springs); Native Android (Material 3 Expressive Spatial vs Effects springs, HCT `surfaceContainerLowest..Highest`, predictive back); Three.js/WebGL ONLY when interactive 3D/shader state earns the GPU budget (`dpr <= 2`, HDR IBL, tone mapping, clean `.dispose()`, zero WebGL on ordinary editorial/SaaS pages).

### Component changes
- Use a real import and its supported options to compare variants in a narrow rail and wide column at the same viewport. Show minimal, long, pending, failed and permission-limited states where relevant. For shared components check detached instances, unbound variables and local overrides before proposing a new variant.
- For consequential actions specify who owns the value, what persists, how competing input resolves and how to recover. For retained AI preferences and delegated permissions, provide inspection, correction and revocation.
- Inspect populated text and icon edges separately. Where the icon set supports paired states, use outlines at rest and a filled shape for selection. Crossfade a changed glyph or label within a stable box when motion helps recognition. Keep the full label accessible if secondary text fades at the edge.
- Keep translated sentences whole. Animate joined scripts by shaped words or lines and check glyph connections mid-transition.

### Coordinated motion
- For simple toggles use a reversible ease-out transition. Keep menu exits brief with a fade and little travel. Use a flat translucent scrim behind blocking web dialogs unless the measured design calls for a costlier effect.
- Move related elements together. Stagger only to explain order. Wait only for a dependency. Derive secondary effects from the same progress value so reversing the main action reverses the whole group. On interruption cancel queued entrances and keep departing controls out of the tab order.
- Discard stale velocity after a pause. A decisive reverse flick cancels dismissal even beyond the distance threshold. For a timed hold, show elapsed time linearly. Leaving the target or releasing early resets the timer.
- When a notification tracks a job, update one message by job ID through completion or failure. Pause expiry during interaction and while the tab is hidden. Keep actions keyboard reachable above overlays.
- In Expo or React Native, use native stack transitions and sheets. Avoid directional pushes between peer tabs. Keep continuous gesture values on the UI thread. Send committed outcomes to application state once. In SwiftUI, tie async work to the view and current input. After a change, discard late results from the previous request.

### Apple-style web surfaces
- Start with the system face. Scale padding and gaps with text in `em` or `rem`. Compare line breaks at enlarged sizes before choosing a custom font.
- For [floating chrome](../cards/03.md#liquid-glass-type-color), use a tinted fill over static backdrop blur. Give wide structural panels more depth than small controls. Strengthen separation over busy content and soften it over quiet areas. Fade the scroll edge only where content passes underneath.
- Check labels over the lightest and darkest frames. Increase weight or background opacity if needed. Keep saturated accents on solid surfaces.
- Dim the background for a blocking task. Offset a parallel inspector without a scrim so the underlying work stays usable.
- Avoid full-screen drift, repeating slow oscillation and brightness flashes on theme changes. For large moves, fade out, reposition, then reveal. Verify [access preferences](../cards/03.md#haptics--access).

## 4. Per-Project `DESIGN.md` & 3-Tier OKLCH Token Handoff

Never leave a project with only throwaway `job.json` notes. Before handing off to Dev or finishing `03_create/`:
- Use [the palette and export guide](../_tools/TOKENS.md) to emit `DESIGN.md`, `tokens.css` and `tokens.json` together. Include all three OKLCH DTCG tiers (primitive, semantic and component), reasons for omissions and relevant `@components/*.html` references.
- Future turns and downstream engineers must consume `DESIGN.md` and `tokens.css` / `tokens.json` so later screens never drift back into AI slop.

## 5. Scoped Post-Build Steering Modes *(from `pbakaus/impeccable`)*

When refining an already-built screen, pick one surgical steering mode rather than mutating unrelated sections:
1. **`bolder`** — *"Scope is sovereign"*: amplify ONLY the designated focal moment; never touch neighboring sections or invent unapproved color/font/radius tokens.
2. **`quieter`** — Dial back chrome noise without collapsing into flat grey: step heavy weights down, trim saturation slightly, tighten motion travel, and replace `#888` grey on color with a contrasting shade that passes §3.
3. **`distill`** — Subtractive edit: remove nested cards, card wrappers around plain prose, redundant badges, modal detours where inline edits work, and dead CSS variants.
4. **`polish`** — Strict 5-tier defect triage without changing direction:
   1. Broken/blocked tasks & data loss
   2. Missing interactive/error/empty states
   3. Flow, hierarchy, or token drift
   4. Visual alignment, spacing, and motion polish
   5. Dead code and CSS cleanup

### Mandatory Stage 6.5 Winner Visual Polish Loop

`Tweak` triage is exempt from this loop: omit `creation.polish` and run `check-creation` without `--require-polish`. For heavy jobs, after the Stage 6 choice, run `node _tools/mira.mjs check-final-gate <private-job.json> --require-selection --require-paired-views`. Build only the selected winner. For light jobs, apply the scoped repair. Record the built artifact in `creation.targetFiles` before starting polish. Capture the two source PNGs for the proof lane. Use 390px mobile and 1440px desktop for web, 320px and 390px phone views for native apps, or full-resolution artwork and a 390px thumbnail for raster. Save the PNG paths in `creation.polish.beforeRenderPaths` and hash the artifact before editing. Run `node _tools/mira.mjs polish-packet <private-job.json> [--out <file>]`. Open **both renders** and work through the **7-point craft checklist**.

1. **Mobile header order** — At 390px, the brand or title appears above or alongside the primary CTA. Check that supporting detail follows the essential proof.
2. **Zero collisions and clipping** — Inspect axis labels, timeline markers, badges, text and artwork for overlap or truncation.
3. **Balance and no dead voids** — Scan all four quadrants for accidental gaps, crowding and detached credits. Check the alignment spine and read the address and lineup at full scale.
4. **Authority and urgency separation** — Keep the shell distinctive. Urgency must stand out from selection. Test when `Undo` becomes available.
5. **Breathing room and focal thesis** — Check the one-sentence opening, primary and secondary CTA hierarchy and space around the focal specimen.
6. **Zero redundant labels** — Read each row or card once. Remove repeated times, statuses and other metadata.
7. **Typography and single elevation** — Check display and body contrast, balanced line breaks, more space above headings than below and a single border or shadow per raised surface.

Fix every visible defect, recapture both views and inspect them again. In `creation.polish`, record the absolute PNG paths in `inspectedViews`, mark each verified checklist ID true and log each defect's viewport, observation, fix and verification in `defectsFound`. Set `creation.polish.artifactPath` to the built file, which must be one of `creation.targetFiles`. For SHA-256 edit proof, `beforeArtifactSha256` and `afterArtifactSha256` must differ when fixes were made. If the first pass is clean, leave `defectsFound` empty and describe concrete observations from both renders in `cleanEvidence`.

Record `passesUsed` (**at most 2 passes**). Confirm `keepsPreserved` and set `verdict` to `pass` only after all defects are resolved. Run `node _tools/mira.mjs check-polish <private-job.json>`. If defects remain or the check fails at the cap, stop and follow [failure routing in §7](../04_review/review.md). Only a passing winner proceeds to final verification.

## 6. Non-Negotiable Slop Bans (Owner Rules & 2nd-Gen Tells)

Never ship:
- Small spaced-out uppercase eyebrows above headings (`letter-spacing > 0.03em`).
- Decorative `01 / 02 / 03` section numbers, empty status pills/badges, or pulsing dots.
- One-sided colored accent stripes on rounded cards (`side-tab`), default 3-column icon-card grids, purple/indigo/cyan AI gradients, or gratuitous glassmorphism/glow.
- Flat single-color hero block + giant headline + thin-line list template, OR the **2026 "white card + tinted icon tile + Inter"** SaaS default, OR `#F4F1EA` + `#D97757` cream/terracotta defaults.
- **2nd-gen AI copy & punctuation tells:** `'A · B · C'` middle-dot strings, `'WORD — fragment'` headlines, `'→'` appended to CTAs, `LABEL // YEAR` headers, default LLM persona/brand cast (`Priya`, `Marcus`, `Kestrel`, `Halcyon`, `Lumen`), invented artisanal specifics (`"Batch No. 047"`, fake uptime/latency cards), or self-virtue filler (`"honest"`, `"quietly"`, `"intentional"`).
- Random colors/props disconnected from the subject's world, file paths, code identifiers, or internal agent jargon on customer-facing screens.

## 7. Handoff & Creation Gate

Record all build artifacts, viewport screenshots (`320`, `390-first`, `390`, `1440-first`, `1440`, `1440-stripped`), verified contrast ratios, interaction states, `whyItWinsAgainstObjectives`, `whatWasRemoved`, and `DESIGN.md` / token paths in `job.json`, then run verification and the creation gate:
```bash
node _tools/mira.mjs lint-copy ../project/dist
node _tools/mira.mjs check-divergence <path-to-private-job.json>
node _tools/mira.mjs verify-print ../project/poster.html --width 1080 --height 1350 --job <path-to-private-job.json> --receipt ../print-proof.json
node _tools/mira.mjs verify <target> --browser --scheme both --receipt <proof.json>
node _tools/mira.mjs check-creation <private-job.json> --require-polish
```
After Stage 6.5 passes, generate a fresh receipt for the final build. Use `verify-print` for artwork or `verify` for web. DOM gate receipts must cover both color schemes: keep `--scheme both` (the default); a `light` or `dark` run is for diagnosis only. Pass the applicable verification and `check-creation --require-polish` (no flag on `Tweak`) before handing the winner to `04_review/`. For jobs where polish is optional and has not started, run `node _tools/mira.mjs check-creation <private-job.json>`.

For a web build, record absolute paths in `creation.receiptPath` (the receipt outside the target) and `creation.targetFiles` (the local build). Record a boolean for each ban in `creation.slopFlags`. Set `verified` only after inspecting the results.

For web revisions, save a passing browser receipt outside the build before editing. Run `node _tools/mira.mjs verify ../project/dist --baseline ../before.json --receipt ../proof.json` afterward. This compares visible controls, labels, destinations and disabled state at each width and theme. Review intentional changes explicitly. If the old build fails, document the failed checks and exercise the affected interactions manually. Compare neighbouring sections before and after any scoped edit. Recreate old receipts that lack 768px measurements.

Use absolute paths in `creation.designMdPath`, `tokensCssPath` and `tokensJsonPath`. Store each named view above as a separate PNG at CSS pixel width in `creation.screenshots.light` and `creation.screenshots.dark` (for example `creation.screenshots.light["390-first"]`). Set `creation.darkModeSupported` to `false` only for a single light theme. Include the 768px overflow measurement and the retry state.
