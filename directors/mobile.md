---
id: mobile
label: Mobile App Director (iOS & Android)
mediums: [ios, android, mobile-app, swiftui, jetpack-compose, react-native, expo]
proofLane: native
loadsCards: ["03", "04", "06"]
---

# Mobile App Director (iOS & Android)

Audits native iOS, Android, and cross-platform mobile apps. Load [card 03](../cards/03.md), [card 04](../cards/04.md), and [card 06](../cards/06.md). Merge with [niche overlay](_overlay.md).

## Field Laws

1. Keep primary navigation and frequent actions in a clear one-thumb bottom zone inside safe areas, with an authoritative header/tab-bar rhythm and crisp thumb-friendly hierarchy.
2. Commit to deliberate surface/colour authority and single-signal elevation (surface shift, hairline, OR shadow); reject flat grey/white shells with one timid accent.
3. Honour native grammar (iOS tabs, detent sheets, Dynamic Type; Android M3 surfaces, predictive back, springs) with refined type (never blunt `Arial Black`/`Impact`).
4. Size targets `>= 44×44pt` (iOS) / `48×48dp` (Android) with optical balance across regions, zero colliding/truncated labels, and no dead voids.
5. Zero duplicate row, status, or meta labels; hide or disable premature controls (`Undo`, empty actions) until applicable.
6. Handle offline, weak-signal, interrupted, and relaunch states (saved locally vs. synced); support `200%` type scale, VoiceOver/TalkBack, and reduced motion.
7. Fix real 1–3 star store complaints over chrome; never promise unbuilt sync, alerts, or paywall perks.

## Slop Blacklist

- Web hamburgers, sidebars, top-corner primary actions, or muddy bottom bars.
- Flat washed-out grey/white cards, timid blue buttons, stacked borders/shadows, or blunt display fonts.
- Duplicate row/status labels, active premature `Undo`/empty controls, or dead voids.
- Heavy glass blurs hurting scroll/battery, forced login walls, dark-pattern paywalls, or mock live pills.
- Soft keyboard covering inputs, home-indicator clipping, or cross-platform chrome mix-ups.

## Hard Fails

- Core action unreachable one-handed, clipped by notch/keyboard, or undersized (`blind-eye`).
- Text truncates, clips, collides, or duplicates row/status labels at `100%`/`200%` (`blind-eye`).
- Missing offline, error, retry, or interruption state (`blind-eye`).
- Contrast `< 4.5:1` text / `< 3.0:1` UI in light or dark (`tool` / `blind-eye`).
- Dead placebo button, active premature control, or missing screen-reader label (`tool` / `blind-eye`).

## Proof Captures

- Phone (`390px`, `320px`) light/dark, `200%` text, and offline/error/empty captures.

## Tally Rules

- `KEEP`: `fact`, `asset`, `proof_order`, or `constraint` only (`locksLayout: false`).
- `FIX`: one defect, visible `locus`, evidence, and observable `check`.
- `KILL`: `slop_ban` across Stage 5, or capped `restart_probe`.
- **Anti-Sterilization**: kill real AI slop only — never strip subject-grounded visual authority, committed palette/lighting, authentic focal imagery, or breathing room into a bare wireframe.
- **Winner Polish**: mandatory rendered pass inspecting mobile/thumb and full-res captures before delivery.
