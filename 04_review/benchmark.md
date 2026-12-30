# Blind design benchmark

Use this for paired **visual** comparisons of existing builds. Use [independent review](review.md) separately for behaviour, accessibility and factual checks.

## Prepare

Choose the briefs and scoring rules before generating designs. Give both builders the same prompt, assets, base project, model, effort, time, tools and revision count. Use fresh contexts. Keep a record of the exact versions. Include failed attempts in the study notes.

Capture the first viewport in both designs at 390 and 1440 CSS pixels wide, device scale 1, with matching heights, content, theme and scroll position. Use standard sRGB PNGs. Remove builder names from the screens and briefs. Keep all run data outside this repository.

Save a manifest with one case per brief. Each pair follows the order in `tools`. Image paths are relative to the manifest.

```json
{
  "tools": ["Mira", "Impeccable 4.13.22"],
  "model": "record exact model and effort",
  "budget": "20 minutes, one revision per build",
  "cases": [{
    "brief": "Help diners find tonight's menu and reserve a table.",
    "entries": [
      {"390": "one/mobile.png", "1440": "one/desktop.png"},
      {"390": "two/mobile.png", "1440": "two/desktop.png"}
    ]
  }]
}
```

```sh
node _tools/mira.mjs compare prepare ../study/manifest.json ../study/run-1
```

The output directory must be new. Send the independent judge **only the judge folder** and the rubric below. The private key stays with the organizer. The tool randomizes A/B separately for each brief and strips PNG text metadata. Visible clues can still identify the builder.

## Judge

Start with both mobile images for each numbered case. Write your first impression before opening the desktop images. Fill each side of `ballot.json` without changing the order, briefs or run identifier.

| Criterion | What to look for |
| --- | --- |
| briefFit | Does the design communicate the requested offer to this audience? |
| hierarchy | Does the eye reach the important content first? |
| actionClarity | Can a visitor identify the next step and its purpose? |
| craft | Are type, imagery, spacing and alignment deliberate and consistent? |
| responsive | Does each size preserve priorities without clipping or crowding? |

Use integers. Give 0 for a missing or unusable outcome, 1 for major obstacles, 2 for mixed results, 3 for a clear result with minor issues and 4 for excellent execution. In `evidence`, cite specific visible details supporting each side's ratings. Return the completed ballot before identities are disclosed.

## Score

Put the returned ballot in the run's `judge` folder. Keep an unchanged copy.

```sh
node _tools/mira.mjs compare score ../study/run-1
```

Each criterion has equal weight. Per-case totals follow the original tool order. Equal totals count as ties. Report every pair, sample size, ties and mean out of 20. A single judge's ratings describe only the supplied screenshots. The tool cannot verify equal effort, judge independence or working interactions. Repeat with multiple judges and briefs before making broader claims.
