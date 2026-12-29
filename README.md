# Mira, the design agent

Mira gives an AI coding agent a design process to follow and checks its work before it can call a design finished. Use it for websites, apps, logos and 3D web pages.

AI agents tend to skip the research, repeat the same few layouts and say "done" without looking at the result. Mira makes the agent study the real subject first, compare several directions, and open the finished page in a real browser.

Mira is a folder of instructions, design lessons and command-line checks. It does not contain an AI model. You bring the agent: Claude Code, Codex, Gemini, Cursor or any other that can read files and run commands.

## What you get

- **A brief from one sentence.** Mira works out the type of project, lists what to research, and picks the lessons that fit.
- **860 design lessons with sources.** Each one says when to use it, what to do and how to check it, with a link to the video it came from. They were drawn from 265 design talks and tutorials. Another 97 candidate lessons were held out because the video did not support them well enough.
- **14 active playbook cards.** Short guides on layout, type, color, logos, motion, iOS, Android, Three.js and more. An agent loads only the ones it needs.
- **Checks that can fail.** Mira flags stock AI phrases and layouts, buttons that do nothing, low contrast, and pages that break on a phone.
- **A design handoff.** One color file becomes a `DESIGN.md`, `tokens.css` and `tokens.json`, so later screens match the first.

## Try it

You need [Node.js](https://nodejs.org) 22.13 or newer. The commands below have nothing else to install.

```bash
git clone https://github.com/KBT887/Mira.git
cd Mira
node _tools/mira.mjs brief "Design a neighbourhood vinyl listening bar website"
```

Mira prints a brief. For this example it recognizes a venue and asks the agent to confirm the real entrance, interior, menu, prices and hours before drawing anything.

To check a site you already have, point Mira at its folder:

```bash
node _tools/mira.mjs lint-copy ../my-site
```

A page headed "Elevate your workflow seamlessly" fails, with the phrase, file and line for each problem.

## Use it with your agent

Open your agent where it can read the Mira folder, then paste this and change the last line:

> Read `AGENTS.md` and `SKILL.md` in the Mira folder and follow its process in order: direction, create, review, learning. Ask me about anything unclear before you design. Keep my project files outside the Mira folder. Do not tell me it is finished until `check-direction`, `check-creation` and `check-review` pass. Show me the finished screens first.
>
> My project: *a website for a neighbourhood vinyl listening bar*

## How a project runs

1. **Direction.** The agent answers six questions about the project, researches the subject and its competitors, and writes down its idea.
2. **Create.** For a new design it makes three different rough versions, picks one, and records what the others got wrong.
3. **Review.** Mira opens the page in a browser at phone and desktop sizes. A separate reviewer then judges it.
4. **Learning.** A correction becomes a rule with a test, so the same mistake is caught next time.

A small fix to a healthy page takes a much shorter path. The [direction method](02_direction/method.md) explains how Mira decides.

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

| Command | What it does |
| --- | --- |
| `brief "<project>"` | Prints the brief, research list and matching lessons |
| `init-job "<project>" --out ../job.json` | Starts a project record, kept outside this folder |
| `references "<project>"` | Suggests where to look for real examples |
| `benchmark <url> <url>` | Records the fonts, colors and layout of live sites |
| `emit-design-md <palette.json> --out <folder>` | Writes `DESIGN.md` and the color tokens ([format](_tools/TOKENS.md)) |
| `lint-copy <folder>` | Flags stock AI wording |
| `verify <folder> --browser --receipt ../proof.json` | Tests the page in a browser and saves a receipt |
| `verify-receipt ../proof.json <folder>` | Confirms nothing changed since that test |
| `check-direction`, `check-creation`, `check-review` | Pass or fail each stage of a project record |

`benchmark` and `verify --browser` need Playwright:

```bash
npm install --no-save playwright
npx playwright install chromium
```

If Playwright lives somewhere else, set `MIRA_PLAYWRIGHT_PATH` to its `index.mjs`. `references` can also search local copies of two outside libraries. Clone them and set `MIRA_OPEN_UI_PATH` and `MIRA_DESIGN_MD_PATH`; both are linked under Credits.

## What Mira can't do

- **It can't promise good taste.** Passing means the required evidence is there and the automated checks found no errors. A person still has to judge the design.
- **It relies on honest records.** Mira checks that the research is filled in and consistent. It can't tell whether an agent really did it.
- **A new design takes a while.** The full path wants five competitors, three roughs and an outside review.
- **Its browser checks can be wrong.** They can miss a fault or flag something that is fine.

Mira was first released in December 2026 and is maintained by one person. Report problems in [Issues](https://github.com/KBT887/Mira/issues).

## What's in the folder

| Folder | Contents |
| --- | --- |
| [cards](cards/CONTEXT.md) | The 14 playbook cards |
| [01_evidence](01_evidence/INDEX.md) | Every lesson and the video behind it |
| [02_direction](02_direction/CONTEXT.md) | How to research and choose an idea |
| [03_create](03_create/CONTEXT.md) | How to build it |
| [04_review](04_review/CONTEXT.md) | How to test and judge it |
| [05_learning](05_learning/CONTEXT.md) | Past corrections and the rules they became |
| [_tools](_tools/CONTEXT.md) | The commands and their tests (`npm test`) |

Keep client work, screenshots and private notes outside this folder.

## License

[MIT](LICENSE). You can use, change and sell work made with Mira, and reuse its code if you keep the copyright notice. The license covers Mira itself. The videos and projects it links to keep their own terms, listed under Credits.

## Credits

The lessons are short summaries in our own words, with links to the original videos. No video, caption file or screenshot is stored here. The speakers and channels have not endorsed Mira.

Mira also adapts ideas from these projects:

- **Apache-2.0:** [`google-labs-code/design.md`](https://github.com/google-labs-code/design.md) (`DESIGN.md` spec, *Specific Reference over Adjectives* & Negative Constraints in `PHILOSOPHY.md`) · [`pbakaus/impeccable`](https://github.com/pbakaus/impeccable) (4 Surface Modes, scoped steering verbs `bolder`/`quieter`/`distill`/`polish`, blind A-before-B critique, `side-tab` ban).
- **MIT:** [`plugin87/ux-ui-agent-skills`](https://github.com/plugin87/ux-ui-agent-skills) (SHA-256 hash-bound browser receipts, 3-tier DTCG tokens, mobile-first & state verification) · [`Nutlope/hallmark`](https://github.com/Nutlope/hallmark) (static/DOM anti-slop & pixel-behind contrast checks) · [`erkamyaman/unslop-anything`](https://github.com/erkamyaman/unslop-anything) (2026 "white card + tinted icon tile + Inter" detector, browser DOM probing, wiring protection) · [`Leonxlnx/taste-skill`](https://github.com/Leonxlnx/taste-skill) (2nd-gen AI copy tells & busy-hero legibility checks) · [`nextlevelbuilder/ui-ux-pro-max-skill`](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) (BM25 + synonym retrieval & provenance SLAs) · [`Owl-Listener/designer-skills`](https://github.com/Owl-Listener/designer-skills) (5 behavioural divergence axes & `Observation / Problem / Fix` critique rubric).
- **CC-BY-4.0:** [`heydamir/unslop`](https://github.com/heydamir/unslop) by Damir Sokolovsky (`@heydamir`) — attribution credit for the adapted **Heavy / Light / Tweak** redesign triage model and "quiet chrome + bright moment" framing.
- **Reference data, read from local clones and not stored here (MIT):** [`21ar/open-ui`](https://github.com/21ar/open-ui) (recorded real-app interactions, `MIRA_OPEN_UI_PATH`) · [`VoltAgent/awesome-design-md`](https://github.com/VoltAgent/awesome-design-md) (brand `DESIGN.md` benchmarks, `MIRA_DESIGN_MD_PATH`).
