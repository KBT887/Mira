# Creation Craft — From Verified Direction to Buildable Screens

Enter this stage ONLY after `node _tools/mira.mjs check-direction <job.json>` passes with zero blocking gaps.

## 1. Logo & Identity First (When Creating or Refreshing a Brand)

Existing brands keep their established marks unless a rebrand is requested. For a new brand, complete the mark before designing screens:
1. **Direction Sheet first:** Anchor the mark in the verified Stage 0 place/culture/competitor truth and a concrete **Brand Noun List** (discard first-tier category cliches).
2. **Earn the symbol:** Decide deliberately between Wordmark, Monogram, Pictorial/Abstract Symbol, or Flexible System — a symbol must earn its place over pure typography.
3. **Prove in pure 1-color black first:** No gradients, shadows, glow, or effects until the silhouette reads cleanly at **16px** (favicon/tab), **24–32px** (nav bar), and **400px** (hero/signage), passes the **doodle/memory test** (Haviv: Appropriate -> Distinctive -> Simple), and maintains thick-line durability (Draplin).
4. **Stress-test across real scenarios:** Ship an inline `currentColor` SVG lockup family (primary horizontal, stacked, compact/icon) verified on dark, light, phone screen, and at least one real-world object/signage scenario.
5. **Derive the visual system from the mark & photography:** Palette, typography, grid rhythm, and motion verb flow naturally from the mark and verified world photography — never bolted on afterward.

## 2. Three Truly Distinct Directions (Colour-Stripped Skeleton Test)

Before building the final site or app:
1. Produce **three rough first screens in separate, isolated contexts** with genuinely different organizing ideas, visual worlds, and reading paths.
2. Strip color, custom fonts, and photography (grayscale structural skeleton check).
   - **Hard rule:** If two roughs share the same layout skeleton, they are ONE direction — kill one and redraw from a different structural thesis.
3. Compare against the Stage 0 customer job and past designs (never repeat the same skeleton twice in a row). Combine elements from two directions ONLY when one unifying idea makes both clearer.

## 3. Universal UI, Typography, Color & Media Craft

Run `node _tools/mira.mjs select --stage create --industry <industry> --topics layout,typography,color,imagery,interaction,motion,accessibility` for verified master rules tied to this build.

### Layout & Hierarchy
- **One focal point per viewport**, at most one filled primary CTA per view; hierarchy must survive blur and grayscale checks.
- **Space groups first:** Outer gap between groups `>= 2x` inner gap within a group; boxes size cleanly to their content; nested radii obey `outer = inner + padding`.
- **Varied section rhythm:** Every section gets the layout its real content demands — never stack repeating identical card grids down the page.
- **Design viewports separately:** Craft **320px** (reflow), **390px** (mobile-first primary), and **1440px** (desktop) deliberately — mobile is never a squished desktop page.

### Niche Typography & Multi-Font Canvas Blending
- Match typeface skeleton (Dynamic / Rational / Geometric) to the niche's world — never default to generic monocultures (`Inter + Roboto`, `Poppins + Montserrat`).
- Blend multiple fonts like a **map legend** (Hoefler): every voice owns one clear functional job (display/editorial, body/UI, tabular numerals/meta), unified either by shared skeleton or deliberate high contrast with optical x-height matching (`size-adjust` / `+-1-2px`).
- Enforce legibility minimums: `>= 16px` mobile body & inputs (prevents iOS auto-zoom), `45-75ch` desktop measure, body line-height `1.45-1.6`, display `1.0-1.15`, `font-variant-numeric: tabular-nums` on times/prices/tables, open-aperture check (`esca`, `Il1`, `0O`, `dbqp`).

### Color, Contrast & Real Photography
- Use OKLCH/HCT 60-30-10 discipline derived from verified subject photography and physical materials; dark-mode surfaces lighten as elevation rises.
- **Measured contrast (never rounded up):** `>= 4.5:1` for body/small text, `>= 3.0:1` for large text and UI boundaries/focus rings, verified in every supported theme.
- **Photography & atmosphere:** For hospitality, venues, food, craft, or physical products, real high-resolution photography (or explicitly labelled art-directed scenes when conceptual) is mandatory. Unify color temperature, pair with smooth multi-stop easing scrims (never flat muddy grey overlays) so overlaid type clears `>= 4.5:1`–`6:1`.

### Interactions, Motion & Platform Craft
- **Frequency-of-use speed law:** `0ms` on 100+/day keyboard/nav actions; `150-200ms` small UI feedback; `200-280ms` dialogs; `< 450ms` large sheets; `ease-out` / critically damped springs (never `ease-in`, never `scale(0)` entrances).
- **Tactile controls:** `:active` `scale(0.97)`, `@media (hover: hover) and (pointer: fine)` touch-safe hovers, `2px` visible `:focus-visible` outline (`0ms`, Forced Colours safe), `>= 44x44px` touch targets (`>= 24x24px` WCAG 2.2 minimum) with safe spacing.
- **Every interactive state real and tested:** hover, focus, active, loading (fixed button width, delayed spinner), empty, error (human fixable message), done, and Undo/confirm on destructive actions. Respect `prefers-reduced-motion`.
- **Platform fidelity:** Native iOS (bottom-third Tab Bar 3–5 items, Safe Areas, detent sheets, Dynamic Type, springs); Native Android (Material 3 Expressive Spatial vs Effects springs, HCT `surfaceContainerLowest..Highest`, predictive back); Three.js/WebGL ONLY when interactive 3D/shader state earns the GPU budget (`dpr <= 2`, HDR IBL, tone mapping, clean `.dispose()`, zero WebGL on ordinary editorial/SaaS pages).

## 4. Non-Negotiable Slop Bans (Owner Rules)

Never ship:
- Small spaced-out uppercase eyebrows above headings (`letter-spacing: 0.1em+` slop).
- Decorative `01 / 02 / 03` section numbers, empty status pills/badges, or pulsing dots.
- Default 3-column icon-card grids, purple/indigo AI gradients, gratuitous glassmorphism/glow.
- Flat single-color hero block + giant headline + thin-line list template.
- Random colors/props disconnected from the subject's world, or fake marketing buzzwords.
- File paths, code identifiers, or internal agent jargon on customer-facing screens.

## 5. Handoff & Creation Gate

Record all build artifacts, viewport screenshots (`320`, `390-first`, `390`, `1440-first`, `1440`, `1440-stripped`), verified contrast ratios, interaction states, and buildable Dev handoff tokens in `job.json`, then run:
```bash
node _tools/mira.mjs check-creation <path-to-private-job.json>
```
Pass `check-creation` before handing off to `04_review/`.
