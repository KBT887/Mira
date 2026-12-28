# Mira — the design agent

Mira's verified evidence library, systematic design-thinking process, and executable quality gates — organized using **ICM (`icm-architect`)** so every lesson, decision, and review check is traceable from first principles to shipped pixels.

Start at [AGENTS.md](AGENTS.md) or browse all 287 verified video records in [01_evidence/INDEX.md](01_evidence/INDEX.md).

## Verified Evidence Status (28 Dec 2026)

| Metric | Count |
| --- | ---: |
| Retained master video records audited | **287** |
| Contact sheets visually inspected | **287 / 287** |
| Active verified teaching videos | **263** |
| Excluded / unusable videos (0 active lessons) | **24** |
| Active verified lessons (timestamp + visual + test checked) | **853** |
| Unsupported / contradicted / weak candidate lessons held out | **97** |

## ICM Pipeline

1. **[01_evidence/](01_evidence/CONTEXT.md)** — Verified lessons across 11 domain collections (`creative`, `direction`, `foundations`, `identity`, `interface`, `platform`, `product`, `research`, `strategy`, `typography`, `usability`) + [INDEX.md](01_evidence/INDEX.md) + [audit-summary.json](01_evidence/audit-summary.json).
2. **[02_direction/](02_direction/CONTEXT.md)** — Mandatory strategic thinking & industry-specific due-diligence protocol ([method.md](02_direction/method.md)): real place verification (Maps, satellite, Street View date/tenant, entrance, interior, menu, hours), real tool complaint & offline/interruption recovery tracing, 5 real competitors, and 1-sentence Swap-Test thesis.
3. **[03_create/](03_create/CONTEXT.md)** — Creation craft ([craft.md](03_create/craft.md)): B&W 16px/32px logo-first system, 3 distinct roughs with grey-skeleton check, niche font selection & multi-font canvas blending, OKLCH color-from-world, WCAG 2.2 AA contrast, interactive states, and platform fidelity (Web, iOS, Android, Three.js).
4. **[04_review/](04_review/CONTEXT.md)** — Independent review & closed-loop learning ([review.md](04_review/review.md)): Mira never approves her own work; cold `390-first` inspection, source verification, blind comparison, restart-on-slop routing, and owner-only preference promotion.
5. **[_tools/](_tools/CONTEXT.md)** — Zero-dependency Node.js CLI & automated tests (`node --test`).

## Local Verification Commands

```bash
node --test _tools/*.test.mjs
node _tools/mira.mjs validate --strict
node _tools/mira.mjs select --stage direction --brief "Boutique vinyl listening bar in Windsor" --limit 12
node _tools/mira.mjs check-direction <path-to-private-job.json>
node _tools/mira.mjs check-creation <path-to-private-job.json>
node _tools/mira.mjs check-review <path-to-private-job.json>
```

Private client jobs, taste verdicts, and raw media stay strictly outside this repository.
