# Continuous learning loop

Every verified failure or owner correction becomes a permanent safeguard through a 7-step loop:
`Correction -> Root cause -> General principle -> Implementation -> Regression test -> Independent verification -> Permanent lesson`.

## Reads

- Verified failure reports or owner corrections from [independent review](../04_review/CONTEXT.md).
- Existing entries in [the learning ledger](ledger.json).
- Relevant workflow contracts and safeguards from [the pipeline](../CONTEXT.md).

## Does

1. Record the correction in neutral, public-safe language with no personal names, client names, or local file paths.
2. Trace the structural root cause instead of patching a one-off symptom.
3. State the general principle that prevents the full class of error.
4. Implement the safeguard in code, gates, or playbook cards and record every touched repo-relative path.
5. Lock the safeguard with a named regression test (`R-XX`).
6. Record the independent reviewer and date. Link `independentVerification.evidence` to a repository file containing the regression ID. The seven original records link to reproducible tests. Those links do not authenticate the original reviewer.
7. Capture the permanent lesson so future runs inherit the rule automatically.

## Makes

- A validated learning record appended to [ledger.json](ledger.json) via `node _tools/mira.mjs log-learning <entry.json>`.

## Check

- Run `node _tools/mira.mjs check-learning` with [mira.mjs](../_tools/mira.mjs) (add `--strict-tests` to require the regression test suite). Every entry must complete all 7 stages, point to existing repository files, carry independent verification, and contain zero private data.
