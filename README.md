# Mira — the design agent

**Plug-and-play, evidence-backed design system for any human or any LLM** (Claude Code, Codex, Gemini/Antigravity, Cursor, or custom agents).

Clone this repo, give Mira a **one-line prompt** for UI, UX, creative direction, logos, typography, iOS/Android apps, or Three.js/WebGL, and run one command to get a focused, verified creative brief, systematic design-thinking workflow, `DESIGN.md` + OKLCH token handoff, and browser-verified quality gates — zero AI slop, zero guesswork, zero external dependencies.

Start at [AGENTS.md](AGENTS.md), load [SKILL.md](SKILL.md), or browse all **289 audited video records** (**265 active**, **860 verified lessons**) in [01_evidence/INDEX.md](01_evidence/INDEX.md).

## Instant Quick-Start (Any LLM)

```bash
# 1. Generate a focused, verified creative brief (uses core and up to two matches from 14 active cards, plus verified master lessons)
node _tools/mira.mjs brief "Design a neighbourhood vinyl listening bar website"

# 2. Scaffold a private job tracker OUTSIDE this repository
node _tools/mira.mjs init-job "Design a neighbourhood vinyl listening bar website" --out ../mira-job.json

# 3. Emit durable DESIGN.md + 3-tier OKLCH tokens and run deterministic lint/browser verification
node _tools/mira.mjs emit-design-md ../project/palette.json --out ../project
node _tools/mira.mjs build-tokens ../project/palette.json --out ../project
node _tools/mira.mjs lint-copy ../project/dist
node _tools/mira.mjs verify ../project/dist --browser --receipt ../proof.json

# 4. Pass all mandatory quality and learning gates before shipping
node _tools/mira.mjs check-direction ../mira-job.json
node _tools/mira.mjs check-creation  ../mira-job.json
node _tools/mira.mjs check-review    ../mira-job.json
node _tools/mira.mjs check-learning
```

Prepare [the palette](./_tools/TOKENS.md) first. `emit-design-md` produces `DESIGN.md` alongside tokens, while `build-tokens` exports tokens alone for color-only work.

For web work, point `creation.targetFiles` at the absolute local build directory and `creation.receiptPath` at the receipt outside it. Use installed Playwright or set `MIRA_PLAYWRIGHT_PATH` to its local module entry. Run `node _tools/mira.mjs verify-receipt ../proof.json ../project/dist` after any handoff. A changed file requires fresh browser checks. A URL alone cannot prove local file identity.

## The 8 Safeguards

1. **Understand Before Designing:** Answer all 6 pre-design questions before pulling lessons; stop and clarify/investigate whenever a brief is ambiguous.
2. **Research According to the Project:** Use the domain-adaptive matrix (venues, fintech, apparel, science guides, logos, trades, software/tools, and **unfamiliar industries** — never force an unrecognized niche into `saas`; log primary sources, conventions learned, and traps avoided).
3. **Make Every Lesson Earn Its Relevance:** Record `whyItApplies`, `choice`, `rejected`, and `test` for every applied lesson; discard irrelevant lessons even from legendary designers.
4. **Challenge Your Own Creative Direction:** Record a concrete `weakness` for every one of the 3 divergent roughs, plus `whyItWinsAgainstObjectives` and `whatWasRemoved` (subtraction pass) on the final choice.
5. **Prevent False Completion:** Verify all 6 observable evidence pillars (rendered desktop & mobile light/dark screens, real working interactions with zero placebos, accessibility & real rendered `:focus-visible`, verified factual content, `DESIGN.md`/tokens + zero slop, independent critique). Missing proof blocks completion.
6. **Enforce Independent & Hash-Bound Proof:** Mira never self-approves. Pair blind A-before-B cold `390-first` critique with `verify --browser --receipt` SHA-256 receipts and executable `check-*` gates.
7. **Continuous Learning Loop:** Feed corrections and misses through `Correction -> Root cause -> General principle -> Implementation -> Regression test -> Independent verification -> Permanent lesson` in [05_learning/CONTEXT.md](05_learning/CONTEXT.md), verified with `check-learning` (owner-only preference promotion).
8. **Study current design references.** For heavy work, benchmark at least two live niche leaders, inspect at least two visual references, and record a stack-compatible UI library and a contemporary style check. See [the direction method](02_direction/method.md).

### Workflow Paths, Surface Modes & Steering
- **3 Triage Paths:** `Heavy` (greenfield brand/site or heavy-slop rebuild -> full 5 rivals + 3 behaviourally divergent roughs), `Light` (sound structure needing visual/state polish -> preserve working wiring, fix audited defects), `Tweak` (surgical fix on a healthy screen -> minimal change only).
- **4 Surface Modes:** `Persuade` (marketing/venues), `Operate` (dashboards/tools/apps), `Read` (docs/articles), `Experience` (story/3D/editorial).
- **Scoped Post-Build Steering:** `bolder` (*"Scope is sovereign"*), `quieter`, `distill`, and 5-tier `polish` triage so refinements never overwrite working work.

### Copy-Paste Prompt for Any AI Agent

> Read `AGENTS.md` and `SKILL.md` in this Mira repository. Answer the 6 pre-design questions first (stop on ambiguity), triage (`Heavy` / `Light` / `Tweak`), and pick one Surface Mode (`Persuade` / `Operate` / `Read` / `Experience`). Run `node _tools/mira.mjs brief "<my prompt>"` and `node _tools/mira.mjs init-job "<my prompt>" --out ../mira-job.json`. Follow `02_direction/method.md` -> `03_create/craft.md` -> `04_review/review.md` -> `05_learning/CONTEXT.md` in order. Emit `DESIGN.md` + OKLCH tokens, run `lint-copy` and `verify --browser --receipt`, and pass `check-direction`, `check-creation`, `check-review`, and `check-learning`. Present finished screens first, then logo/mark proof, scenarios, derived system, built next + cuts, and 6-pillar verification evidence.

## What's Inside (ICM-Architect Structure)

| Folder | Purpose |
| --- | --- |
| **[cards/](cards/CONTEXT.md)** | **14 active portable Master Playbook Cards** (`core.md` + `01`–`09`, `11`–`14`, each `<= 3,500` chars; `core.md <= 3,400` chars) covering all 8 Safeguards, triage, surface modes, UI/web floor, UX laws, logo thinking, niche font blending, buttons/motion, iOS HIG, Android Material 3, Three.js/WebGL, Awwwards art direction, and Stage 0 research. |
| **[01_evidence/](01_evidence/INDEX.md)** | **289 audited video records** (226 with captions and frames, 30 visual only, 9 limited, 24 excluded, **860 verified lessons kept**, **97 weak/unsupported claims held out**) across 11 collections and 19 design topics. |
| **[02_direction/](02_direction/method.md)** | **Safeguards 1–3 and 8** 6 pre-design questions + stop on ambiguity, Triage (`Heavy`/`Light`/`Tweak`), 4 Surface Modes, Domain-Adaptive Research Matrix + Unfamiliar Industries, Untrusted Web Data Fencing, `whyItApplies`/`choice`/`rejected`/`test` lesson vetting, live benchmarks, modern design references, 5 rivals, and 1-sentence Swap-Test thesis. |
| **[03_create/](03_create/craft.md)** | **Safeguard 4 + craft:** Logo-first B&W `16px`/`32px` proof, 3 rough directions diverging on **5 Behavioural Axes** + grey skeleton check + concrete `weakness` per rough + `whyItWinsAgainstObjectives` & `whatWasRemoved`, `320`/`390`/`1440` viewports, `DESIGN.md` + OKLCH tokens handoff, scoped steering (`bolder`/`quieter`/`distill`/`polish`), and 1st/2nd-gen AI slop bans. |
| **[04_review/](04_review/review.md)** | **Safeguards 5–7:** 6 observable completion pillars, blind A-before-B cold `390-first` critique before `verify` JSON, placebo-control tests, `90%/110%/200%` zoom + `4x` SVG check, `Observation / Problem / Fix` table, Locked `Keep` selectors, hash-bound receipts, and handoff to continuous learning. |
| **[05_learning/](05_learning/CONTEXT.md)** | **Safeguard 7:** 7-step continuous learning loop (`Correction -> Root cause -> General principle -> Implementation -> Regression test -> Independent verification -> Permanent lesson`), owner-only preference promotion, and `check-learning`. |
| **[_tools/](_tools/CONTEXT.md)** | Zero-dependency Node.js CLI (`brief`, `init-job`, `cards`, `select`, `emit-design-md`, `build-tokens`, `lint-copy`, `verify`, `verify-receipt`, `check-direction`, `check-creation`, `check-review`, `check-learning`, `validate`, `stats`, `trace`) and automated test suite (`node --test`). |

## Verified Evidence Totals (28 Dec 2026)

| Metric | Count |
| --- | ---: |
| Retained master video records audited | **289** |
| Frames / contact sheets inspected | **289 / 289** |
| Active verified teaching videos | **265** |
| Excluded / unusable videos (0 active lessons) | **24** |
| Candidate lessons reviewed | **957** |
| Active verified lessons | **860** |
| Unsupported / contradicted / weak candidate lessons held out | **97** |

## Attributions & Open-Source Inspiration

Mira synthesizes original engineering and research workflows alongside selected patterns adapted from these open-source projects (only the proven craft and verification primitives; zero external bloat or telemetry):

- **Apache-2.0:** [`google-labs-code/design.md`](https://github.com/google-labs-code/design.md) (`DESIGN.md` spec, *Specific Reference over Adjectives* & Negative Constraints in `PHILOSOPHY.md`) · [`pbakaus/impeccable`](https://github.com/pbakaus/impeccable) (4 Surface Modes, scoped steering verbs `bolder`/`quieter`/`distill`/`polish`, blind A-before-B critique, `side-tab` ban).
- **MIT:** [`plugin87/ux-ui-agent-skills`](https://github.com/plugin87/ux-ui-agent-skills) (SHA-256 hash-bound browser receipts, 3-tier DTCG tokens, mobile-first & state verification) · [`Nutlope/hallmark`](https://github.com/Nutlope/hallmark) (static/DOM anti-slop & pixel-behind contrast checks) · [`erkamyaman/unslop-anything`](https://github.com/erkamyaman/unslop-anything) (2026 "white card + tinted icon tile + Inter" detector, browser DOM probing, wiring protection) · [`Leonxlnx/taste-skill`](https://github.com/Leonxlnx/taste-skill) (2nd-gen AI copy tells & busy-hero legibility checks) · [`nextlevelbuilder/ui-ux-pro-max-skill`](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) (BM25 + synonym retrieval & provenance SLAs) · [`Owl-Listener/designer-skills`](https://github.com/Owl-Listener/designer-skills) (5 behavioural divergence axes & `Observation / Problem / Fix` critique rubric).
- **CC-BY-4.0:** [`heydamir/unslop`](https://github.com/heydamir/unslop) by Damir Sokolovsky (`@heydamir`) — attribution credit for the adapted **Heavy / Light / Tweak** redesign triage model and "quiet chrome + bright moment" framing.
- **Reference data, read from local clones and not stored here (MIT):** [`21ar/open-ui`](https://github.com/21ar/open-ui) (recorded real-app interactions, `MIRA_OPEN_UI_PATH`) · [`VoltAgent/awesome-design-md`](https://github.com/VoltAgent/awesome-design-md) (brand `DESIGN.md` benchmarks, `MIRA_DESIGN_MD_PATH`).

Private client jobs, screenshots, and taste verdicts stay strictly outside this repository.
