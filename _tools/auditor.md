# Review a page

Run from the Mira root with Node 22.13 or newer. Browser commands try local Playwright, then playwright-core, then standard Windows per-user Python Playwright drivers. Set `MIRA_PLAYWRIGHT_PATH` to a trusted entry file or package directory to pin a driver. The matching Chromium build must already be available. No command installs dependencies.

## Capture and review

```sh
node _tools/mira.mjs audit ../site/index.html --out ../review-01
node _tools/mira.mjs perf http://localhost:3000
```

Open `report.html` offline. Select a numbered region to find its suggestion and follow the link back. The adjacent `audit.json` contains coordinates in document pixels, metrics and warnings. Use a fresh output directory per run. Screenshots may contain private information. Only audit pages you trust and keep reports outside your source tree.

Both commands sample 390×844 and 1440×900 in separate browser contexts. They wait for load, then fonts (up to three seconds), then one second. Performance warnings use local budgets of 2500 ms for largest contentful paint, 0.1 for the sum of layout shifts without recent input and 200 ms for long-task time above 50 ms per task. Unavailable measurements are null. Transfer bytes can omit cached or cross-origin data. These are single-load diagnostics. Use repeated runs on comparable hardware for decisions. No interaction latency or field Core Web Vitals are inferred.

The audit checks overflow, missing image alternatives, potentially unnamed controls and images that finished loading with no usable pixels. After sampling initial performance the audit requests laid-out native lazy images and waits up to three seconds. Pending images are excluded. It flags jumps over heading levels in the visible document outline, including explicit ARIA headings. Text below 12 CSS pixels gets a readability warning, not a conformance verdict.

The audit samples rendered text against background pixels using the same masks as browser verification. It flags ratios below 4.5:1 for ordinary text or 3:1 for large text. Review text filled with background artwork separately. The audit skips those fills, SVG text and unsampled glyphs. It does not exercise controls or keyboard focus.

The audit also flags clipped or gradient headings, competing actions, badge clusters, repeated feature cards and vague repeated links. Review each in context. A pattern cannot establish who made the page. Run `node --test _tools/patterns.test.mjs` to measure precision and recall on the 18 labeled examples. Keep [full verification](../04_review/review.md) separate.

## Iterate locally

```sh
node _tools/mira.mjs live http://localhost:3000 --out ../changes.css
node _tools/mira.mjs watch ../site/src
```

Live opens a preview and a separate editor. Change the CSS or viewport for immediate pattern feedback. Reset clears the preview. Save writes one new CSS file. Review and integrate it yourself. Closing either window ends the session. A reload clears injected CSS. Strict style policies can block injection.

Watch checks source files individually as you save and prints one JSON record per file. It ignores dependencies, common build folders and Git metadata. Stop with Ctrl+C. Run `verify` for project-wide checks. No editor or global hooks are installed.

## Compare

Use [blind paired judging](../04_review/benchmark.md) for two builds from the same brief. See [two reproducible repairs](../docs/audits/README.md) for a smaller example.
