# Independent review

Start with [the blind read](review.md#3-blind-a-before-b-critique-cold-first-fold-before-verifier-output). Seal it before opening the brief or diagnostics. Then use [targeted reads](../_tools/CONTEXT.md) and §§1, 4–7 to test the finished work. Record findings and verdict in the private job. Route failures back. Present only after `check-review` passes.

Auditing a prior review? Preserve the job, original images and failed findings. Recheck the cold read and run `verify-receipt <receipt> <build> --agent` for each receipt. Exit 1 signals a mismatch. Compare `recorded` and `unmatched` hashes. `priorOnly` covers the old capture. Run `check-review <job.json> --require-polish` (omit the flag for tweaks) and `check-learning --agent`. An audit alone cannot approve delivery.
