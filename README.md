# Mira — the design agent

**Plug-and-play, evidence-backed design system for any human or any LLM** (Claude Code, Codex, Gemini/Antigravity, Cursor, or custom agents).

Clone this repo, give Mira a **one-line prompt** for UI, UX, creative direction, logos, typography, iOS/Android apps, or Three.js/WebGL, and run one command to get a focused, verified creative brief, systematic design-thinking workflow, and executable quality gates — zero AI slop, zero guesswork, zero external dependencies.

Start at [AGENTS.md](AGENTS.md), load [SKILL.md](SKILL.md), or browse all **287 verified video records** in [01_evidence/INDEX.md](01_evidence/INDEX.md).

## Instant Quick-Start (Any LLM)

```bash
# 1. Generate a focused, verified creative brief (routes core + top 2 cards + top verified master lessons)
node _tools/mira.mjs brief "Design a boutique vinyl listening bar website in Windsor"

# 2. Scaffold a private job tracker OUTSIDE this repository
node _tools/mira.mjs init-job "Design a boutique vinyl listening bar website in Windsor" --out ../mira-job.json

# 3. Pass all three mandatory quality gates before shipping
node _tools/mira.mjs check-direction ../mira-job.json
node _tools/mira.mjs check-creation  ../mira-job.json
node _tools/mira.mjs check-review    ../mira-job.json
```

### Copy-Paste Prompt for Any AI Agent

> Read `AGENTS.md` and `SKILL.md` in this Mira repository. Run `node _tools/mira.mjs brief "<my prompt>"` and `node _tools/mira.mjs init-job "<my prompt>" --out ../mira-job.json`. Follow `02_direction/method.md` -> `03_create/craft.md` -> `04_review/review.md` in order. Do not skip any gate (`check-direction`, `check-creation`, `check-review`). Present the finished screens first, then logo/mark proof, scenarios, derived system, and verification evidence.

## What's Inside (ICM-Architect Structure)

| Folder | Purpose |
| --- | --- |
| **[cards/](cards/CONTEXT.md)** | **13 portable Master Playbook Cards** (`core.md` + `01`–`09`, `11`–`13`, each `<= 3,400` chars) covering UI must-haves, UX laws, logo thinking, niche font blending, buttons/motion physics, iOS HIG, Android Material 3, Three.js/WebGL, Awwwards art direction, and Stage 0 competitor/place research. |
| **[01_evidence/](01_evidence/INDEX.md)** | **287 independently audited master videos** (287/287 contact sheets visually inspected, **853 verified lessons kept**, **97 weak/unsupported claims held out**) across 11 collections and 19 design topics. |
| **[02_direction/](02_direction/method.md)** | Mandatory **Stage 0–5 strategic thinking & industry-specific due diligence** (Maps/satellite/Street View tenant checks for places; real complaints & offline/interruption recovery for tools; 5 real competitors; 1-sentence Swap-Test thesis). |
| **[03_create/](03_create/craft.md)** | **Logo-first B&W 16px/32px proof**, 3 distinct rough directions with colour-stripped skeleton checks, separate `320`/`390`/`1440` viewports, WCAG 2.2 AA contrast, all interactive states, and explicit AI-slop bans. |
| **[04_review/](04_review/review.md)** | **Independent review & learning protocol** — Mira never approves her own work; cold `390-first` inspection, source verification, blind comparison, restart-on-slop routing, and owner-only preference promotion. |
| **[_tools/](_tools/CONTEXT.md)** | Zero-dependency Node.js CLI (`brief`, `init-job`, `cards`, `select`, `check-*`, `validate`, `stats`, `trace`) and automated test suite (`node --test`). |

## Verified Evidence Totals (28 Dec 2026)

| Metric | Count |
| --- | ---: |
| Retained master video records audited | **287** |
| Contact sheets visually inspected | **287 / 287** |
| Active verified teaching videos | **263** |
| Excluded / unusable videos (0 active lessons) | **24** |
| Active verified lessons | **853** |
| Unsupported / contradicted / weak candidate lessons held out | **97** |

Private client jobs, screenshots, and taste verdicts stay strictly outside this repository.
