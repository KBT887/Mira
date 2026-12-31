# Continuous learning loop

Every verified failure or owner correction becomes a permanent safeguard through a 7-step loop:
`Correction -> Root cause -> General principle -> Implementation -> Regression test -> Independent verification -> Permanent lesson`.

## Reads

- Verified failure reports or owner corrections from [independent review](../04_review/CONTEXT.md).
- Existing entries in [the learning ledger](ledger.json) and [the owner calibration log](calibration.json).
- Relevant workflow contracts and safeguards from [the pipeline](../CONTEXT.md).

## Does

1. Record the correction in neutral, public-safe language with no personal names, client names, or local file paths.
2. Trace the structural root cause instead of patching a one-off symptom.
3. State the general principle that prevents the full class of error.
4. Implement the safeguard in code, gates, or playbook cards and record every touched repo-relative path.
5. Lock the safeguard with a named regression test (`R-XX`).
6. Record the independent reviewer and date. Link `independentVerification.evidence` to a repository file containing the regression ID. The seven original records link to reproducible tests. Those links do not authenticate the original reviewer.
7. Capture the permanent lesson so future runs inherit the rule automatically.

## Owner Calibration Loop, Private Decoy Pool & Niche Promotion

- For a taste correction, separate the owner's stated reason from any inference. Keep one-off choices local. For a recurring pattern, identify the narrowest affected component class and check its existing rule. Strengthen a matching rule in place. Bring conflicting instructions to the owner before generalizing.
- **Declared owner attestation (`by: "owner"` / `--by owner`):** Recording `by: "owner"` or passing `--by owner` is a **declared owner attestation** recorded **only on the owner's explicit instruction** — not an authenticated identity check, and the flag does not physically stop a model from running the CLI. Only explicit owner verdicts may enter [calibration.json](../05_learning/calibration.json), add images to an external decoy pool, promote a permanent taste rule, or promote a niche file to `directors/niches/<slug>.md`; models and reviewers must never pass `--by owner`, write `by: "owner"`, or self-promote on their own initiative.
- **Owner-only calibration (`calibration.json`):** Append explicit owner verdicts (`by: "owner"`: `pick`, `blend`, `reject_slop`, `reject_other`) via `node _tools/mira.mjs calibrate-log <entry.json> [--calibration <path>] [--ledger <path>]`. Entries must hold zero local paths, zero emails/phones/addresses, and zero image filenames or slop assets inside the repo; `reject_slop` entries require `imageSha256`. Non-owner verdicts are rejected.
- **External private decoy pool (never in repo):** Store owner-rejected slop screenshots strictly outside the Mira repository via `node _tools/mira.mjs decoy-add <image> --decoy-dir <dir> --id <slug> --medium <id> --niche "<text>" --reason "<text>" --by owner [--tags a,b] [--force]` (owner-only; strips PNG metadata chunks and emits a clean `calibrationTemplate`). Inspect and verify SHA-256 byte integrity with `node _tools/mira.mjs decoy-list --decoy-dir <dir> [--medium <id>] [--niche "<text>"]`. Slop images and private decoy pools NEVER enter the Mira repo.
- **Blind canary line-up:** Build shuffled, metadata-stripped blind line-ups outside the repo with `canary-prepare` and anti-tamper grade them with `canary-grade <run-dir>` (see [review.md](../04_review/review.md)).
- **Owner-gated niche promotion:** Preview with `--dry-run` first. Promote a verified `director.overlay` additively to `directors/niches/<slug>.md` only with `by: "owner"` and a verified ledger ID (plus optional owner calibration ID) via `node _tools/mira.mjs promote-niche <job.json> --slug <slug> --by owner --ledger-id <L-XX> [--calibration-id <CAL-XX>] [--dry-run] [--force]`.

## Makes

- A validated learning record appended to [ledger.json](ledger.json) via `node _tools/mira.mjs log-learning <entry.json>`.
- Owner-only verdict records appended to [calibration.json](calibration.json) via `node _tools/mira.mjs calibrate-log <entry.json>`.
- External private decoy pools (outside this repo) via `decoy-add`, and owner-promoted additive niche files (`directors/niches/<slug>.md`) via `promote-niche`.

## Check

- Run `node _tools/mira.mjs check-learning` with [mira.mjs](../_tools/mira.mjs) (add `--strict-tests` to require the regression test suite). Every entry must complete all 7 stages, point to existing repository files, carry independent verification, and contain zero private data.
- Run `node _tools/mira.mjs check-calibration [--calibration <path>] [--ledger <path>]` to verify `calibration.json` schema, owner-only authority (`by: "owner"`), ledger/niche links, and privacy/no-slop guards.
- Run `node _tools/mira.mjs calibration-stats [--calibration <path>] [--ledger <path>] [--min-samples 3] [--threshold 0.60]` to review judge/director agreement rates, slop false-pass rates, and drift alerts.
