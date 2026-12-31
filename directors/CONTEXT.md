# Field Directors

Use one medium card for Heavy and Light work. Add the [niche overlay](_overlay.md) for Heavy jobs and unfamiliar Light jobs. From v6 onward, review the real drafts after [checking concepts](../02_direction/method.md#6-three-independent-concepts). Light jobs use the card on the repaired work.

## Reads

- The routed director card below (loaded via `node _tools/mira.mjs director "<prompt>"`), plus any owner-promoted niche file at `directors/niches/<slug>.md` if one exists for the niche.
- The blind `final-gate-packet` for Heavy work, or `polish-packet` for the finished result.
- Global bans in [core.md](../cards/core.md) and the active stage rules in [method.md](../02_direction/method.md) and [review.md](../04_review/review.md).

## Does

Review the rendered task in context, without the builder's rationale. Compare against the verified leaders. Earlier jobs with a disposable probe use `director-packet` and `check-tally` first. A recorded rejection still blocks progress.

### Stage 6 — Paired judging

Use a fresh blind judge independent of the builders and any prior reviewer. For Heavy jobs record one entry in `finalGate.conceptContrasts` for every pair of passing directions. If all pass, cover A/B, A/C and B/C. Confirm `distinct` only when you can point to a difference in the idea and the experience. Drop or redraw variants that change only labels, colors or layout.

```json
[{ "ids": ["A", "B"], "distinct": true, "evidence": "A lets visitors arrange a tasting by flavor. B guides them through a grower's harvest to choose a seasonal box." }]
```

Use original PNGs in each passing direction's `renderPaths`. Pair 390 and 1440 for web, 320 and 390 for native, or thumbnail and full resolution for artwork. Check both web color schemes.

For an optional private judge test from v6 onward, run `compose-sheet` with default settings on the first eligible pair in each direction, smaller view first. If testing a probe, submit the probe image itself. Keep the candidate sheet in its direction's `renderPaths` alongside the source PNGs. Use matching private decoy sheets and `canary-prepare`. Inspect both sides, run `canary-grade` and save the absolute `finalGate.canaryRunDir`. Never claim an unrun test passed.

### Stage 6.5 — Winner Visual Polish Pass

Follow the [winner polish procedure](../03_create/craft.md) after selection. Inspect both original renders against the seven craft checks and stop if defects remain after two passes. Tweaks are exempt.

## Tally Rules

- Anti-sterilization: keep authentic artwork, space and the strongest idea. Fix the specific defect. During Winner Polish, compare the actual task and changed views at 1x and 2x.
- `KEEP`: `fact`, `asset`, `proof_order`, or `constraint` only (`locksLayout: false`).
- `FIX`: one defect, visible `locus`, evidence, and observable `check`.
- `KILL`: `slop_ban` across Stage 5, or capped `restart_probe`.

## Makes

- Save any required overlay and existing probe tally in the private job outside this repository.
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

- For existing probe jobs, use `node _tools/mira.mjs check-tally <private-job.json>` to check the blind review and restart limits.
- Run `node _tools/mira.mjs decoy-list --decoy-dir <dir> [--medium <id>] [--niche "<text>"]` to verify external decoy pool SHA-256 integrity, `node _tools/mira.mjs canary-prepare --decoy-dir <dir> --out <new-dir> [--medium <id>] [--niche "<text>"] [--decoy-count 1] [--leader <img1>] [--seed <str>] <candidate1> [candidate2 ...]` to build a shuffled blind line-up outside the repo, and `node _tools/mira.mjs canary-grade <run-dir>` to anti-tamper grade `ballot.json` against `key.json` (wire optional `canaryRunDir` into `director.tally` or `finalGate`).
- Run `node _tools/mira.mjs check-divergence <private-job.json>` (or `png1 png2 ...`) to reject paint-swapped clones over 70% 32x32 structural wireframe overlap, and `node _tools/mira.mjs verify-print <html-or-image>` for print, poster, or flat raster checks.
- Run `node _tools/mira.mjs final-gate-packet <private-job.json>` and `node _tools/mira.mjs check-final-gate <private-job.json> --require-paired-views` before Pick-or-Blend. After the choice, run `node _tools/mira.mjs check-final-gate <private-job.json> --require-selection --require-paired-views` for Stage 6 sign-off before full build.
- For agreement statistics, drift alerts and owner-only niche promotion, follow the [learning protocol](../05_learning/CONTEXT.md).
- Run `node _tools/mira.mjs next <private-job.json>` to see the next permitted step and blockers.
