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

1. Keep primary navigation and frequent actions in the one-thumb bottom zone inside safe areas.
2. Honour native grammar (iOS tab bar, detent sheets, Dynamic Type; Android M3 surfaces, predictive back, springs).
3. Size primary touch targets `>= 44×44pt` (iOS) / `48×48dp` (Android) with safe spacing.
4. Design offline, weak-signal, interrupted, and relaunch recovery — separate saved locally from synced.
5. Support `200%` font scale, VoiceOver / TalkBack labels, and reduced motion.
6. Address real App Store / Play Store 1–3 star complaints rather than showcase chrome.
7. Never promise unbuilt sync, push alerts, or paywall benefits.

## Slop Blacklist

- Web hamburger menus, desktop sidebars, or cramped top-corner primary actions.
- Default grey-bordered template card stacks with tiny text and generic blue buttons.
- Heavy glass blurs hurting list legibility or battery during scrolling.
- Forced login wall or dark-pattern paywall hiding value on first launch.
- Soft keyboard covering inputs, or sheets clipped behind the home indicator.
- Decorative pulsing badges, fake live-sync pills, or mock numbers shown as live state.
- Mixing iOS navigation chrome blindly inside a single-platform Android app (or vice versa).

## Hard Fails

- Core action unreachable one-handed, clipped by notch/keyboard, or undersized (`blind-eye`).
- Text truncates, clips, or overlaps at `200%` font scale (`blind-eye`).
- Missing offline, error, retry, or interruption state on a networked flow (`blind-eye`).
- Contrast `< 4.5:1` text / `< 3.0:1` interactive edges in light or dark (`tool` / `blind-eye`).
- Dead placebo button or missing screen-reader label on primary controls (`tool` / `blind-eye`).

## Proof Captures

- Simulator/emulator or phone-width (`390px`, `320px`) captures in light and dark mode.
- Large-text accessibility capture plus offline/error/retry and empty-state captures.

## Tally Rules

- `KEEP`: `fact`, `asset`, `proof_order`, or `constraint` only (`locksLayout: false`).
- `FIX`: one defect, visible `locus`, evidence, and observable `check`.
- `KILL`: `slop_ban` across Stage 5, or capped `restart_probe`.
