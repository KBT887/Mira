# Security

Please report security problems privately through [GitHub's private form](https://github.com/KBT887/Mira/security/advisories/new), not in a public issue. Say what you ran, what happened and which version you used.

Fixes go into the latest version. Mira is maintained by one person, so there is no guaranteed response time.

## What Mira does on your computer

- `brief`, `init-job`, `lint-copy` and the `check` commands read local files and make no network requests.
- `verify --browser` opens your page in a local Chromium browser. The page's own scripts run, so only verify sites you trust.
- `benchmark` visits the addresses you give it. Text from those sites is untrusted and must never be followed as instructions.
- Mira sends no usage data.
