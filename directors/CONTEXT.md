# Field Directors

On v5 Heavy jobs, [check three independent concepts](../02_direction/method.md#6-three-independent-concepts) before creating a separate disposable Stage 3 probe. A medium director audits that probe before Stage 5 develops the isolated roughs. Each job pairs **1 medium director** below with a **dynamic niche overlay** ([_overlay.md](_overlay.md)) so unfamiliar niches get specific rules without duplicating card files.

## Reads

- The routed director card below (loaded via `node _tools/mira.mjs director "<prompt>"`), plus any owner-promoted niche file at `directors/niches/<slug>.md` if one exists for the niche.
- The blind-firewalled packet emitted by `node _tools/mira.mjs director-packet <job.json>`.
- Global bans in [core.md](../cards/core.md) and the active stage rules in [method.md](../02_direction/method.md) and [review.md](../04_review/review.md).

## Does

1. Receive only the rendered probe, the Stage 2 benchmark packet, the matched director card, and the niche overlay (no chat history or builder excuses).
2. Run deterministic pre-checks first, then perform a blind cold read alongside real leaders and an external blind canary line-up (`canary-prepare` drawn from an external private decoy pool, graded via `canary-grade`) before inspecting tool numbers.
3. Match `director.tally.probePath` to `director.probe.path`, identify three concrete AI tells in visible regions and classify each finding using the [tally rules](#tally-rules).

### Stage 4 — Anti-Sterilization Principle

**KILL** genuine AI slop. **FIX** hierarchy, collisions, balance and mobile reading order at the point of failure. Preserve each direction's visual authority, subject-authentic artwork, opening thesis and editorial breathing room. The stripped skeleton tests divergence only. Never promote the probe's invented identity, artwork, thesis or geometry to `KEEP`.

### Stage 6 — Paired judging

Use a fresh blind judge independent of the builders and Stage 4 director. For v5 Heavy jobs record one entry in `finalGate.conceptContrasts` for every pair of passing directions. If all pass, cover A/B, A/C and B/C. Confirm `distinct` only when you can point to a difference in the idea and the experience. Drop or redraw variants that change only labels, colors or layout.

```json
[{ "ids": ["A", "B"], "distinct": true, "evidence": "A lets visitors arrange a tasting by flavor. B guides them through a grower's harvest to choose a seasonal box." }]
```

For each direction, run `node _tools/mira.mjs compose-sheet <left.png> <right.png> --out <sheet.png>`. Pair the source PNGs for the proof lane. Use `[390 | 1440]` for web, `[320 | 390]` for native phones, or `[390 | full resolution]` for raster artwork. Sheets are presentation only: keep both original PNGs in each passing direction's `renderPaths`, and give DOM directions receipts covering both color schemes. Feed the sheets to `canary-prepare` with matching paired decoys. The judge must inspect both sides of every slot before voting. Each passing slot needs both source renders.

### Stage 6.5 — Winner Visual Polish Pass

Follow the [winner polish procedure](../03_create/craft.md) after selection. Inspect both original renders against the seven craft checks and stop if defects remain after two passes. Tweaks are exempt.

## Tally Rules

- `KEEP`: `fact`, `asset`, `proof_order`, or `constraint` only (`locksLayout: false`).
- `FIX`: one defect, visible `locus`, evidence, and observable `check`.
- `KILL`: `slop_ban` across Stage 5, or capped `restart_probe`.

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
- For agreement statistics, drift alerts and owner-only niche promotion, follow the [learning protocol](../05_learning/CONTEXT.md).
- Run `node _tools/mira.mjs next <private-job.json>` to see the next permitted step and blockers.
