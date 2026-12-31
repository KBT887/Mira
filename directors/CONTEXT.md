# Field Directors

Medium-specific directors that audit a disposable Stage 3 diagnostic probe before Stage 5 builds three isolated directions. Each job pairs **1 medium director** below with a **dynamic niche overlay** ([_overlay.md](_overlay.md)) so unfamiliar niches get specific rules without duplicating card files.

## Reads

- The routed director card below (loaded via `node _tools/mira.mjs director "<prompt>"`), plus any owner-promoted niche file at `directors/niches/<slug>.md` if one exists for the niche.
- The blind-firewalled packet emitted by `node _tools/mira.mjs director-packet <job.json>`.
- Global bans in [core.md](../cards/core.md) and the active stage rules in [method.md](../02_direction/method.md) and [review.md](../04_review/review.md).

## Does

1. Receive only the rendered probe, the Stage 2 benchmark packet, the matched director card, and the niche overlay (no chat history or builder excuses).
2. Run deterministic pre-checks first, then perform a blind cold read alongside real leaders and an external blind canary line-up (`canary-prepare` drawn from an external private decoy pool, graded via `canary-grade`) before inspecting tool numbers.
3. Record `director.tally.probePath` matching `director.probe.path`, three concrete AI tells tied to visible regions, and tally every finding as `keep` (facts, assets, proof priority only — never layout geometry), `fix` (targeted defect + check), or `kill` (slop ban or capped `restart_probe`).

### Stage 4 — Anti-Sterilization Principle

**KILL** genuine AI slop. **FIX** hierarchy, collisions, balance and mobile reading order at the point of failure. Preserve visual authority, committed shell chrome, subject-authentic artwork, the opening thesis and editorial breathing room. Never reduce the work to a bare wireframe. The stripped skeleton tests divergence only. Carry the design intent forward without locking probe geometry.

### Stage 6 — Paired judging

For each direction, run `node _tools/mira.mjs compose-sheet <left.png> <right.png> --out <sheet.png>`. Pair the source PNGs for the proof lane. Use `[390 | 1440]` for web, `[320 | 390]` for native phones, or `[390 | full resolution]` for raster artwork. Sheets are presentation only: keep both original PNGs in each passing direction's `renderPaths`, and give DOM directions receipts covering both color schemes. Feed the sheets to `canary-prepare` with matching paired decoys. The judge must inspect both sides of every slot before voting. Each passing slot needs both source renders.

### Stage 6.5 — Winner Visual Polish Pass

`Tweak` triage is exempt. For heavy jobs, build only the selected winner. For light jobs, apply the scoped repair. Record `creation.targetFiles`, then inspect both source renders for that proof lane with `node _tools/mira.mjs polish-packet <private-job.json> [--out <file>]` and the [7-point craft checklist in §5](../03_create/craft.md). Fix visible defects, recapture both views and record before/after SHA-256 edit proof. Set `creation.polish.artifactPath` to one of `creation.targetFiles`. Allow at most **2 passes**. Stop if defects remain or `node _tools/mira.mjs check-polish <private-job.json>` fails.

## Makes

- `director.overlay` and `director.tally` entries inside the private job file outside this repository.
- External blind canary run folders (`key.json`, `judge/ballot.json`, metadata-stripped PNG slots) and private decoy pools strictly outside this repository — slop images NEVER enter the Mira repo.
- Owner-promoted additive niche files (`directors/niches/<slug>.md`) only via `node _tools/mira.mjs promote-niche` (`by: "owner"`), linked to [continuous learning](../05_learning/CONTEXT.md) and optionally [calibration.json](../05_learning/calibration.json).

## 7 Medium Directors

| ID | Card | Mediums | Proof lane | Loads cards |
| --- | --- | --- | --- | --- |
| `print` | [print.md](print.md) | Flyers, posters, printed menus, labels, packaging, brochures, door signs | `raster` | `11`, `12` |
| `web` | [web.md](web.md) | Websites, landing pages, venues, storefronts, editorial guides | `dom` | `07`, `13`, `14` |
| `product-ui` | [product-ui.md](product-ui.md) | Dashboards, SaaS workspaces, tables, forms, checkout, booking flows | `dom` | `05`, `06`, `02` |
| `mobile` | [mobile.md](mobile.md) | iOS and Android native or cross-platform apps | `native` | `03`, `04`, `06` |
| `brand` | [brand.md](brand.md) | Logos, wordmarks, monograms, brand identity systems | `raster` | `12`, `08`, `11` |
| `campaign` | [campaign.md](campaign.md) | Pitch decks, slide decks, social posts, carousels, ads, thumbnails, email headers | `raster` | `07`, `11` |
| `spatial` | [spatial.md](spatial.md) | Three.js, WebGL, shaders, 3D spatial web experiences | `dom` | `01`, `02`, `07` |

## Check

- Run `node _tools/mira.mjs check-tally <private-job.json>` to verify director routing, overlay completeness, blind independence, canary check, three AI tells, and `keep` / `fix` / `kill` rules.
- Run `node _tools/mira.mjs decoy-list --decoy-dir <dir> [--medium <id>] [--niche "<text>"]` to verify external decoy pool SHA-256 integrity, `node _tools/mira.mjs canary-prepare --decoy-dir <dir> --out <new-dir> [--medium <id>] [--niche "<text>"] [--decoy-count 1] [--leader <img1>] [--seed <str>] <candidate1> [candidate2 ...]` to build a shuffled blind line-up outside the repo, and `node _tools/mira.mjs canary-grade <run-dir>` to anti-tamper grade `ballot.json` against `key.json` (wire optional `canaryRunDir` into `director.tally` or `finalGate`).
- Run `node _tools/mira.mjs check-divergence <private-job.json>` (or `png1 png2 ...`) to reject paint-swapped clones over 70% 32x32 structural wireframe overlap, and `node _tools/mira.mjs verify-print <html-or-image>` for print, poster, or flat raster checks.
- Run `node _tools/mira.mjs final-gate-packet <private-job.json>` and `node _tools/mira.mjs check-final-gate <private-job.json> --require-paired-views` before Pick-or-Blend. After the choice, run `node _tools/mira.mjs check-final-gate <private-job.json> --require-selection --require-paired-views` for Stage 6 sign-off before full build.
- Run `node _tools/mira.mjs calibration-stats [--calibration <path>] [--ledger <path>] [--min-samples 3] [--threshold 0.60]` to monitor Field Director and judge agreement rates vs. owner verdicts and slop false-pass drift.
- Run `node _tools/mira.mjs promote-niche <job.json> --slug <slug> --by owner --ledger-id <L-XX> [--calibration-id <CAL-XX>] [--dry-run] [--force]` for owner-only additive promotion to `directors/niches/<slug>.md`.
- Run `node _tools/mira.mjs next <private-job.json>` to see the next permitted step and blockers.
