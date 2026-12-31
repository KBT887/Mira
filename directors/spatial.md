---
id: spatial
label: Spatial, 3D & Motion Director
mediums: [threejs, webgl, 3d, shader, glsl, spatial, r3f, interactive-3d]
proofLane: dom
loadsCards: ["01", "02", "07"]
---

# Spatial, 3D & Motion Director

Audits Three.js, WebGL, shaders, React Three Fiber, and interactive 3D web experiences. Load [card 01](../cards/01.md), [card 02](../cards/02.md), and [card 07](../cards/07.md). Merge with [niche overlay](_overlay.md).

## Field Laws

1. Earn the GPU budget: use 3D only when depth, lighting, or inspection beats crisp 2D media.
2. Frame an intentional lit hero composition on `390px` and `1440px` with optical balance across quadrants — no clipping, dead voids, or runaway zoom.
3. Commit to a physical surface palette and deliberate lighting (HDR/IBL, tone mapping, material contrast) over washed-out fog or flat grey/white shells with one timid accent.
4. Keep brand/title readable (`>= 4.5:1`) above the fold before secondary CTAs, with refined typography (never blunt `Arial Black`/`Impact`) and single-signal HUD elevation.
5. Keep HUD clean: zero colliding, truncated, or duplicate HUD/status labels; hide/disable premature controls (`Undo`, empty actions) until applicable.
6. Cap `dpr <= 2`, call `.dispose()`, hold smooth frame pacing, and ship graceful non-WebGL and `prefers-reduced-motion` fallbacks.
7. Provide clear interaction cues and keyboard controls that never trap scroll or focus.

## Slop Blacklist

- Spinning neon wireframe sphere, cyan/purple torus knot, washed-out fog void, or starfield haze.
- Heavy bloom hiding flat geometry, muddy materials, or weak silhouettes.
- Uncontrolled `OrbitControls`, scroll-jacking, or dead voids trapping visitors.
- Brand/title under secondary CTAs, or white text over bright shaders without a scrim.
- Colliding/duplicate HUD labels, blunt `Arial Black`/`Impact` titles, stacked chrome, or active premature controls.
- Unbounded DPR leaving a blank load, or gimmick 3D on ordinary docs/dashboards.

## Hard Fails

- Blank screen, WebGL console error, or dead reduced-motion fallback (`tool` / `blind-eye`).
- Brand/title or CTA `< 4.5:1` text / `< 3.0:1` UI, unreadable above fold, or outranked by secondary CTA (`tool` / `blind-eye`).
- Controls trap scroll/focus, subject clips outside `390px`/`1440px`, or HUD labels collide/duplicate (`blind-eye`).
- Gimmick 3D, unbounded DPR, active premature control, or severe jank (`blind-eye`).

## Proof Captures

- `390-first`, `1440-first`, interacted, and reduced-motion PNGs plus console-clean `verify --browser`.

## Tally Rules

- `KEEP`: `fact`, `asset`, `proof_order`, or `constraint` only (`locksLayout: false`).
- `FIX`: one defect, visible `locus`, evidence, and observable `check`.
- `KILL`: `slop_ban` across Stage 5, or capped `restart_probe`.
- **Anti-Sterilization**: kill real AI slop only — never strip subject-grounded visual authority, committed palette/lighting, authentic focal imagery, or breathing room into a bare wireframe.
- **Winner Polish**: mandatory rendered pass inspecting `390px` mobile and `1440px` desktop captures before delivery.
