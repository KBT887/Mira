# Independent review

An independent reviewer begins with [the blind read](review.md) in section 3 and seals the observations before seeing diagnostics or the builder's rationale. Then inspect the original requirements, outputs and evidence using [targeted reads](../_tools/CONTEXT.md) and sections 4–7. Record evidence, failures and verdict in the private job. Return failed work to its owner. Only an explicit owner verdict can promote a preference.

For an audit of an existing review, start with the recorded cold read and original images. Leave the job intact. Recheck each receipt with `verify-receipt <receipt> <build> --agent`. A mismatch exits 1. `priorOnly` describes the old capture, `recorded` and `unmatched` show the file hashes. Run `check-review <job.json> --require-polish` (omit the flag for tweaks) and `check-learning --agent`. Keep all failed findings. A receipt or audit alone cannot approve delivery.
