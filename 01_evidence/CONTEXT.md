# Evidence

Read [the format](../_shared/lesson.md), the assigned topic in `sources.json` and its corresponding study notes only. Write that topic's JSON file here. During initial curation the source list and notes for each worker are supplied in the assignment. Compare each lesson with its original observation. Flag unusable material. Check unique source IDs and decision tests with `node --test` before release.

[Android study](android.md) documents the visual checks behind the Compose lessons. [Review intervals](data-provenance.json) apply to each active record from its own audit date. Use `node _tools/mira.mjs validate --strict` from the repo root to flag overdue reviews. Recheck the source before advancing a date. Refresh [the ledger](INDEX.md) with `node _tools/mira.mjs trace`.
