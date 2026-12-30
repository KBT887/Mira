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
2. Frame cleanly on load across `390px` and `1440px` without clipping or runaway zoom.
3. Light intentionally (physical contrast, HDR/IBL, tone mapping), not flat primitives.
4. Keep overlaid copy and CTAs readable (`>= 4.5:1`) over animated backgrounds.
5. Cap `dpr <= 2`, call `.dispose()`, and hold smooth frame pacing on modest hardware.
6. Ship a graceful non-WebGL and `prefers-reduced-motion` fallback keeping all content usable.
7. Provide clear interaction cues and keyboard controls that never trap scroll or focus.

## Slop Blacklist

- Spinning neon wireframe sphere, cyan/purple torus knot, or generic starfield haze.
- Scroll-jacking that traps visitors before core info or actions.
- Heavy bloom/glow hiding flat geometry, muddy materials, or weak silhouettes.
- Uncontrolled `OrbitControls` hijacking mobile scroll or drifting into void.
- White text directly over high-contrast animated shaders with no scrim.
- Unbounded DPR/shadows or heavy assets leaving a blank loading screen.
- Adding 3D decoration onto ordinary docs, menus, or dashboards.

## Hard Fails

- Blank screen, WebGL console error, or dead fallback under reduced motion (`tool` / `blind-eye`).
- Headline or CTA `< 4.5:1` text / `< 3.0:1` UI over the live canvas (`tool` / `blind-eye`).
- Controls trap scroll or focus, or subject clips outside `390px`/`1440px` (`blind-eye`).
- Gimmick 3D with zero link to the subject or user goal (`blind-eye`).
- Unbounded DPR, missing loading state, or severe jank/flicker (`blind-eye`).

## Proof Captures

- `390-first`, `1440-first`, interacted-state, and reduced-motion fallback PNGs.
- Console-clean `verify --browser` output covering contrast, overflow, and focus.

## Tally Rules

- `KEEP`: `fact`, `asset`, `proof_order`, or `constraint` only (`locksLayout: false`).
- `FIX`: one defect, visible `locus`, evidence, and observable `check`.
- `KILL`: `slop_ban` across Stage 5, or capped `restart_probe`.
