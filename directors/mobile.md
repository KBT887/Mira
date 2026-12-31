---
id: mobile
label: Mobile App Director (iOS & Android)
mediums: [ios, android, mobile-app, swiftui, jetpack-compose, react-native, expo]
proofLane: native
loadsCards: ["03", "04", "06"]
---

# Mobile App Director (iOS & Android)

Load [card 03](../cards/03.md), [card 04](../cards/04.md), and [card 06](../cards/06.md). Merge with [niche overlay](_overlay.md).

## Field Laws

1. Keep primary navigation and frequent actions within thumb reach at the bottom, inside safe areas. Give headers and tabs clear hierarchy.
2. Use decisive colour and one elevation cue (surface shift, hairline or shadow).
3. Honour native grammar (iOS tabs, detent sheets, Dynamic Type; Android M3 surfaces, predictive back, springs) with refined type (never blunt `Arial Black`/`Impact`).
4. Size targets `>= 44×44pt` (iOS) / `48×48dp` (Android) with balanced spacing and clear labels.
5. Zero duplicate row, status, or meta labels; hide or disable premature controls (`Undo`, empty actions) until applicable.
6. Handle offline, weak-signal, interrupted, and relaunch states (saved locally vs. synced); support `200%` type scale, VoiceOver/TalkBack, and reduced motion.
7. Prioritize real 1–3 star complaints. Only promise working sync, alerts and perks.
8. Pair themed gestures like drawing in sand with a labelled field or button. Test with a keyboard, VoiceOver and TalkBack without motion.
9. Name the route while both options are open, before the fork. For multiple entrances, let people correct the pin. Show both parties the same sign text and verified landmark.
10. Offer Skip only between verified start and end points. Name the destination, allow return and leave playback alone if ignored.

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
- **Anti-Sterilization**: preserve visual authority, subject imagery, palette, lighting and breathing room.
- **Winner Polish**: inspect mobile/thumb and full-res renders before delivery.
