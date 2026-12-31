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
2. At `390px` and `1440px`, frame the feature people need to inspect. Test the closest and widest views and let people return to the starting position.
3. Compare geometry, material and lighting with the subject. Check that a change of angle reveals detail and that performance cuts preserve distinctive shapes and surface contrast.
4. Test labels and controls against the brightest and darkest frames and during transitions. Make sure they leave the inspected area visible.
5. For product views compare the model with the actual product photos, including the selected variant and its close-up details.
6. Cap `dpr <= 2`, call `.dispose()`, hold smooth frame pacing, and ship graceful non-WebGL and `prefers-reduced-motion` fallbacks.
7. Provide clear interaction cues and keyboard controls that never trap scroll or focus.

## Slop Blacklist

- A generic scene unrelated to the inspection task, or bloom and fog that hide poor geometry or materials.
- Uncontrolled `OrbitControls` or scroll hijacking that leaves the visitor stuck.

## Hard Fails

- Blank screen, WebGL console error, or dead reduced-motion fallback.
- Contrast below 4.5:1 for normal text or 3:1 for large text and essential controls in any camera state.
- Controls trap scroll/focus, subject clips outside `390px`/`1440px`, or HUD labels collide/duplicate.
- Unbounded DPR, severe jank or misleading material or scale.

## Proof Captures

- Inspect for blank frames across scroll and lighting states. Record the renderer with frame costs. Software rendering cannot establish GPU performance.
- `390-first`, `1440-first`, interacted, and reduced-motion PNGs plus console-clean `verify --browser`.

## Tally Rules

[Shared tally rules](CONTEXT.md#tally-rules)
