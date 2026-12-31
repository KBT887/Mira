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
4. Measure hit areas against the platform card, including at large text sizes. Check for overlapping targets.
5. Check that controls become available when their prerequisites are met.
6. Interrupt a save and relaunch offline. Check the last local change against the last confirmed sync.
7. Replay the failure behind a low-rated review. Verify the advertised alerts and perks on the device.
8. Pair themed gestures like drawing in sand with a labelled field or button. Test with a keyboard, VoiceOver and TalkBack without motion.
9. Name the route while both options are open, before the fork. For multiple entrances, let people correct the pin. Show both parties the same sign text and verified landmark.
10. Offer Skip only between verified start and end points. Name the destination, allow return and leave playback alone if ignored.

## Slop Blacklist

- Web hamburgers, sidebars, top-corner primary actions, or muddy bottom bars.
- Flat washed-out grey/white cards, timid blue buttons, stacked borders/shadows, or blunt display fonts.
- Heavy glass blurs hurting scroll/battery, forced login walls, dark-pattern paywalls, or mock live pills.
- Soft keyboard covering inputs, home-indicator clipping, or cross-platform chrome mix-ups.

## Hard Fails

- Core action unreachable one-handed, clipped by notch/keyboard, or undersized (`blind-eye`).
- Text truncates, clips, collides, or duplicates row/status labels at `100%`/`200%` (`blind-eye`).
- Missing offline, error, retry, or interruption state (`blind-eye`).
- Contrast `< 4.5:1` text / `< 3.0:1` UI in light or dark (`tool` / `blind-eye`).
- Dead placebo button, active premature control, or missing screen-reader label (`tool` / `blind-eye`).

## Proof Captures

- For motion, record phone, OS and release build on the slowest supported device. Mark unavailable hardware checks pending. Trace frame pacing during navigation and data loading. Check interactive back, recycled rows, one haptic per detent and no stale results after leaving and returning.

- Phone (`390px`, `320px`) light/dark, `200%` text, and offline/error/empty captures.

## Tally Rules

[Shared tally rules](CONTEXT.md#tally-rules)

- **Anti-Sterilization**: preserve visual authority, subject imagery, palette, lighting and breathing room.
- **Winner Polish**: inspect mobile/thumb and full-res renders before delivery.
