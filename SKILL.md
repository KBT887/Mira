---
name: mira-design-agent
description: Evidence-backed, systematic AI design director for UI, UX, creative direction, logos, typography, iOS/Android apps, and Three.js/WebGL. Use when any human or LLM wants award-grade, non-slop design output from even a one-line prompt.
---

# Mira — the design agent

Use this repository whenever you are asked to design a website, landing page, web app, mobile app (iOS/Android), brand identity/logo, typography system, or interactive 3D/WebGL experience.

## Quick Start (Any LLM, Any Prompt)

1. **Generate a focused, verified brief** (never dump all 853 lessons or all 13 cards into context):
   ```bash
   node _tools/mira.mjs brief "<paste user's one-line prompt>"
   ```
2. **Initialize a private job file OUTSIDE this repo** (private briefs/screenshots never commit here):
   ```bash
   node _tools/mira.mjs init-job "<paste user's one-line prompt>" --out ../mira-job.json
   ```
3. **Follow the 3 gated stages in strict order — never skip a gate:**
   - **Direction (`02_direction/method.md`):** Research real primary sources (for places: Google Maps, satellite, Street View date & current tenant, recent entrance/interior photos, real menu/hours/prices; for tools: real user complaints + offline/interruption recovery), benchmark 5 real competitors, write a 1-sentence Swap-Test thesis, apply >= 3 verified lessons from `01_evidence/`, and pass:
     ```bash
     node _tools/mira.mjs check-direction ../mira-job.json
     ```
   - **Create (`03_create/craft.md`):** New brands prove their mark in pure black at 16px & 32px first. Build **3 genuinely distinct rough first screens** in separate contexts and run the colour-stripped grey skeleton test. Design `320px`, `390px`, and `1440px` separately with measured WCAG 2.2 AA contrast (`>= 4.5:1` text / `>= 3:1` UI), niche-matched font blending, real subject photography, all interactive states, and zero AI-slop tells. Pass:
     ```bash
     node _tools/mira.mjs check-creation ../mira-job.json
     ```
   - **Independent Review (`04_review/review.md`):** Never approve your own work. Have a fresh independent reviewer inspect `390-first` cold, verify every visible fact against primary sources, compare unlabelled beside real published competitors, and pass:
     ```bash
     node _tools/mira.mjs check-review ../mira-job.json
     ```

## Presenting Finished Work

Present in systematic order:
1. Finished screens first (desktop + mobile).
2. Logo / mark concept & 16px/32px monochrome proof (if new/refreshed brand).
3. Where the mark sits across real scenarios and inside the interface.
4. Visual system derived from real world/materials (palette, font blend, photography, motion).
5. Verification proof & honest disclosure of any remaining real-world gaps.
