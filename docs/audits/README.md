# Two repairs to a workshop guide

North Quay is a fictional open studio event. These screenshots come from the same [working page](guide.html) at 390 pixels. The demonstration uses no client material.

| Before | After |
| --- | --- |
| ![The last word is cut off and links repeat](before.png) | ![The complete event name and three destination links](after.png) |

## 1. Restore the missing weekend

The headline looked like “Open studio” on mobile. The final word was present in the HTML, but a single line and hidden overflow cut it off. Mira flagged `clipped_heading` at both 390 and 1440 pixels. Removing the no-wrap and clipping styles lets the full name occupy as many lines as it needs. The schedule moves down with it.

## 2. Identify each workshop destination

Each of three different links said “Learn more”. A reader navigating by links alone had no way to tell them apart. Mira reported `vague_link_labels` once for the group. The revised labels name the print shop, kiln room and dye garden. Each still opens the corresponding workshop details.

## Reproduce the comparison

Run from the Mira root with unused output folders.

```sh
node _tools/mira.mjs audit "docs/audits/guide.html?before" --out ../guide-original
node _tools/mira.mjs audit docs/audits/guide.html --out ../guide-revised
```

Both viewport reports went from two pattern flags to zero in Chromium. This demonstrates two specific repairs. It does not measure visitor behaviour or certify accessibility.
