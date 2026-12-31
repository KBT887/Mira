<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/header-dark.png">
    <img src="docs/images/header-light.png" alt="Mira" width="830">
  </picture>
</h1>

**Mira gives your AI coding agent a design process, and checks the work before the agent can call it finished.** Use it for websites, apps, logos and 3D web pages.

Left alone, AI agents tend to skip the research, repeat the same few layouts and say "done" without looking. Mira makes the agent study the real subject, compare several directions and open the finished page in a real browser.

Mira is a folder of instructions, design lessons and command-line checks. It does not contain an AI model. You bring the agent: Claude Code, Codex, Gemini, Cursor or any other that can read files and run commands.

## Try it

You need [Node.js](https://nodejs.org) 22.13 or newer. There is nothing else to install for this.

```bash
git clone https://github.com/KBT887/Mira.git
cd Mira
node _tools/mira.mjs brief "Design a neighbourhood vinyl listening bar website"
```

Mira works out that this is a real venue, and tells the agent what to find out before it draws anything. Part of what it prints:

```text
- [ ] Real exterior entrance and signage observed (or photo gap honestly disclosed)
- [ ] Real interior atmosphere, lighting, and seating observed (no stock/AI stand-ins)
- [ ] Actual menu/offerings, prices, and hours cross-checked against primary owner sources
- [ ] Real customer complaints gathered from recent reviews
```

## How a project runs

<p>
  <img src="docs/images/mira-ask.png" alt="" width="104" align="left"><br>
  <strong>1. Direction</strong><br>
  The agent studies your subject and competitors. Three designers independently explore the same brief, keeping your supplied identity intact.
  <br clear="left">
</p>

<p>
  <img src="docs/images/mira-work.png" alt="" width="104" align="left"><br>
  <strong>2. Create</strong><br>
  A blind judge compares the roughs. You pick a direction or blend the ideas, and Mira builds only your choice.
  <br clear="left">
</p>

<p>
  <img src="docs/images/mira-stuck.png" alt="" width="104" align="left"><br>
  <strong>3. Review</strong><br>
  Mira tests the page in a real browser, then a separate reviewer judges it.
  <br clear="left">
</p>

<p>
  <img src="docs/images/mira-glad.png" alt="" width="104" align="left"><br>
  <strong>4. Learning</strong><br>
  Your correction becomes a rule with a test, so the same mistake is caught next time.
  <br clear="left">
</p>

A small fix to a healthy page takes a much shorter path. The [direction method](02_direction/method.md) explains how Mira decides.

## Made with Mira

<img src="docs/images/example-moon-guide.png" alt="A Moon guide for December 2026 on a desktop and a phone. A large photo of the Moon sits beside its phase, brightness and distance, with a strip of 31 small Moons for choosing the day." width="830">

A guide to the Moon for every night of December 2026. It passes Mira's browser checks in light and dark mode at phone and desktop sizes. Moon images: [NASA](https://svs.gsfc.nasa.gov/5587/).

## Use it with your agent

Open your agent where it can read the Mira folder, paste this, and change the last line:

```text
Read AGENTS.md and SKILL.md in the Mira folder and follow its process in order:
direction, create, review, learning. Ask me about anything unclear before you design.
Keep my project files outside the Mira folder. Do not tell me it is finished until
check-direction, check-creation and check-review pass. Show me the finished screens first.

My project: a website for a neighbourhood vinyl listening bar
```

## What's inside

- **860 design lessons with sources.** Each says when to use it, what to do and how to check it, and links to the video it came from. They come from 265 design talks and tutorials.
- **14 active playbook cards.** Short guides on layout, type, color, logos, motion, iOS, Android, Three.js and more. The agent loads only the ones it needs.
- **7 Field Directors + Dynamic Niche Overlay.** Medium specialists ([directors/CONTEXT.md](directors/CONTEXT.md)) for print/flyers, web, product UI, mobile, brand, campaigns/decks, and 3D, paired with additive per-job niche rules to judge real drafts and inspect the finished work. Verified overlays promote additively to `directors/niches/<slug>.md` only with owner approval (`by: "owner"`).
- **Owner-Only Calibration, Blind Canaries & Drift Telemetry.** Log explicit owner verdicts in [calibration.json](05_learning/calibration.json) (zero local paths, PII, or slop files in the repo), store owner-rejected slop screenshots only in an external private decoy pool, optionally test judges with shuffled blind canary line-ups, and track judge/director agreement and slop false-pass drift.
- **Checks that can fail.** Mira flags stock AI phrases and layouts, buttons that do nothing, low contrast, and pages that break on a phone.
- **A design handoff.** One color file becomes a `DESIGN.md`, `tokens.css` and `tokens.json`, so later screens match the first.

[How the folder is organized](CONTEXT.md)

## The 8 Safeguards

1. **Understand first.** Stop and ask when the request is unclear.
2. **Research the real subject.** A restaurant, a bank and a science guide each need different facts.
3. **Make each lesson earn its place.** Record why it applies, and drop it if it doesn't.
4. **Challenge the idea.** Name a weakness in every rough version.
5. **Prove it is finished.** Screens, working controls, accessibility, facts, design files and a review are all required.
6. **Never self-approve.** A different reviewer signs off, and changing the site afterwards voids its test receipt.
7. **Learn from corrections.** Only the owner can turn a personal preference into a rule.
8. **Study current work.** Look at live leading sites and real product screens, and take the reasoning without copying the look.

## Commands

Run these from the Mira folder as `node _tools/mira.mjs <command>`.

### Working with an agent

Start once with `init-job "<request>" --out ../job.json --agent`. This writes the complete private job and returns the route and suggested lessons for its scope. Resume with `next ../job.json --agent`. Follow the named gate and its owner. Use `guide review 3` for a numbered playbook section or `view ../job.json direction.intake` for one field. [Agent output and evidence](./_tools/CONTEXT.md) explains which details remain in files.

### Command reference

| Command | What it does |
| --- | --- |
| `audit <file-or-url> --out <folder>` | [Annotated mobile and desktop reports](./_tools/auditor.md) ? [Before and after](./docs/audits/README.md) |
| `perf <file-or-url>` | Sample load performance and flag budget overruns |
| `live <file-or-url> --out <new.css>` | Preview CSS changes and export a patch |
| `watch <source-folder>` | Check each source file on save |
| `compare prepare` / `compare score` | [Judge two builds blind](./04_review/benchmark.md) |
| `brief "<project>"` | Prints the brief, research list and matching lessons |
| `init-job "<project>" --out ../job.json` | Starts a project record, kept outside this folder |
| `references "<project>"` | Suggests where to look for real examples |
| `benchmark <url> <url>` | Records the fonts, colors and layout of live sites |
| `emit-design-md <palette.json> --out <folder>` | Writes `DESIGN.md` and the color tokens ([format](_tools/TOKENS.md)) |
| `lint-copy <folder>` | Flags stock AI wording |
| `verify <folder> --browser --receipt ../proof.json` | Tests the page in a browser and saves a receipt |
| `verify-receipt ../proof.json <folder>` | Confirms nothing changed since that test |
| `director "<project>"` | Routes and prints the matched Field Director card (`--list` lists all 7) |
| `concept-packet ../job.json --out ../concepts.json` | Gives three isolated designers the same neutral brief after research (Heavy v5+) |
| `check-concepts ../job.json` | Checks the three independent concepts before building the drafts (Heavy v5+) |
| `director-packet ../job.json --out ../packet.json` | Emits a blind-firewalled audit packet outside this repo |
| `check-tally ../job.json` | Passes or fails the Field Director's `keep / fix / kill` tally |
| `check-divergence ../job.json` | Checks 32x32 wireframe overlap (`<= 70%`), archetypes, `KEEP` retention and Pick-or-Blend cards (also accepts 2+ PNGs) |
| `verify-print <file>` | Checks HTML print/poster layouts in Chromium or flat PNG/JPEG/WebP dimensions honestly (no OCR) |
| `final-gate-packet ../job.json --out ../fg.json` | Emits a blind-firewalled Stage 6 judge packet outside this repo |
| `check-final-gate ../job.json` | Passes or fails Stage 6 3-way independence, retries, honest drops, divergence and `--require-selection` |
| `next ../job.json` | Reports the next permitted step, owner, command and blockers |
| `check-direction ../job.json` | Checks the brief, constraints and research |
| `check-creation ../job.json` | Passes or fails the build |
| `review-proof ../job.json` | Prints the [cold review record](04_review/review.md) for `review.proof` |
| `check-review ../job.json` | Passes or fails the review |
| `calibrate-log <entry.json> [--calibration <path>] [--ledger <path>]` | Appends an owner-only (`by: "owner"`) verdict (`pick`, `blend`, `reject_slop`, `reject_other`) to [calibration.json](05_learning/calibration.json) (`reject_slop` requires `imageSha256`; zero paths, PII, or slop files in repo) |
| `check-calibration [--calibration <path>] [--ledger <path>]` | Validates [calibration.json](05_learning/calibration.json) schema, owner-only authority, ledger/niche links, and privacy/no-slop guards |
| `calibration-stats [--calibration <path>] [--ledger <path>] [--min-samples 3] [--threshold 0.60]` | Computes judge and Field Director agreement rates vs. owner verdicts, slop false-pass rates, and drift alerts |
| `decoy-add <image> --decoy-dir <dir> --id <slug> --medium <id> --niche "<text>" --reason "<text>" --by owner [--tags a,b] [--force]` | Adds an owner-rejected slop image to an external private decoy pool (outside repo), strips PNG metadata chunks, and prints a clean `calibrationTemplate` |
| `decoy-list --decoy-dir <dir> [--medium <id>] [--niche "<text>"]` | Lists external private decoys and verifies SHA-256 byte integrity |
| `canary-prepare --decoy-dir <dir> --out <new-dir> [--medium <id>] [--niche "<text>"] [--decoy-count 1] [--leader <img1>] [--seed <str>] <candidate1> [...]` | Builds a shuffled blind line-up (`key.json`, `judge/ballot.json`, metadata-stripped PNG slots) outside this repo |
| `canary-grade <run-dir>` | Anti-tamper grades `ballot.json` against `key.json` and fails if any decoy passed (`canaryPassedDecoy: true`; optional `canaryRunDir` wires into `director.tally` / `finalGate`) |
| `promote-niche <job.json> --slug <slug> --by owner --ledger-id <L-XX> [--calibration-id <CAL-XX>] [--dry-run] [--force]` | Owner-only additive promotion of a verified `director.overlay` to `directors/niches/<slug>.md` linked to a verified ledger ID |

`audit`, `perf`, `live`, `benchmark` and `verify --browser` use Playwright and Chromium. If needed, install them locally.

```bash
npm install --no-save playwright
npx playwright install chromium
```

If Playwright lives somewhere else, set `MIRA_PLAYWRIGHT_PATH` to its `index.mjs`. `references` can also search local copies of two outside libraries. Clone them and set `MIRA_OPEN_UI_PATH` and `MIRA_DESIGN_MD_PATH`; both are linked in [Credits](CREDITS.md).

## What Mira can't do

- **It can't promise good taste.** Passing means the required evidence is there and the automated checks found no errors. A person still has to judge the design.
- **It relies on honest records.** Mira checks that the research is filled in and consistent. It can't tell whether an agent really did it.
- **A new design takes a while.** The full path wants five competitors, three roughs and an outside review.
- **Its browser checks can be wrong.** They can miss a fault or flag something that is fine.

Mira was first released in December 2026 and is maintained by one person. Report problems in [Issues](https://github.com/KBT887/Mira/issues), or read [how to contribute](CONTRIBUTING.md).

## License

[MIT](LICENSE). You can use, change and sell work made with Mira, and reuse its code if you keep the copyright and license text with it. The Mira character and logo are not part of that license. Please don't use them as your own.

The lessons are short summaries in our own words, and the speakers have not endorsed Mira. [Credits](CREDITS.md) lists the open-source projects Mira adapts and their licenses.
