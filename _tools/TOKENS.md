# Project colors and design handoff

Keep the source palette in the target project, outside this repository. Save this example as `../project/palette.json` and replace the decisions, colors and pairs with those used in the actual design.

```json
{
  "name": "Departure board",
  "direction": "Follow the printed timetable. Align departure times in a single column so riders can compare services. Leave destination names enough room to wrap.",
  "voice": "Name the destination first. Explain a delay before offering a different route.",
  "omitted": { "motion": "Riders need to scan multiple rows without movement." },
  "spacing": { "row": 8, "group": 24 },
  "radii": { "button": 6 },
  "typography": {
    "departure": { "family": "Inter", "size": 18, "weight": 600, "lineHeight": 1.5 }
  },
  "rules": ["Use tabular numerals for departure times.", "Keep the original time visible during delays."],
  "primitive": {
    "ink": [0.2, 0, 0],
    "paper": [1, 0, 0],
    "blue": [0.45, 0.11, 255]
  },
  "semantic": { "text": "ink", "surface": "paper", "action": "blue" },
  "component": { "button-text": "surface", "button-fill": "action" },
  "contrast": [
    ["text", "text", "surface"],
    ["text", "button-text", "button-fill"],
    ["ui", "button-fill", "surface"]
  ]
}
```

From the Mira root, run one command.

```sh
node _tools/mira.mjs emit-design-md ../project/palette.json --out ../project
```

This creates `DESIGN.md`, `tokens.css` and `tokens.json`. Regenerate the handoff after changing the palette. Mira refuses to overwrite a hand-written design document. New documents record both token file hashes. The creation check rejects a changed or mixed token pair. Earlier unstamped documents retain structural checks until regenerated. Generated files are replaced, so record durable decisions in the palette. A direction can include specific reference paths such as `@components/departure.html` and typography, spacing or interaction notes. The Markdown is human-readable guidance with a separate token export.

For a token-only export, omit the prose fields and run `node _tools/mira.mjs build-tokens ../project/palette.json --out ../project`. This leaves any design document unchanged.

## Updating an existing design

Start with the named product and its current design document. Compare its approved decisions with the active theme, component imports and rendered states. Keep a source path or URL for each decision. Treat a public-site reconstruction as a draft. Confirm computed values against loaded styles or a second template and keep local overrides scoped to their component. Leave undocumented intent unknown.

Before changing a shared token, inspect its consumers. Match by purpose, then try the change on one reversible example. Diff the previous handoff against the new one and preserve accepted decisions unless superseded. Check a real component in each supported theme against the exported values, including focus and failure states. Record unresolved differences in the job.

## Optional decisions

- `spacing` and `radii` map names to nonnegative pixel values. Both commands write CSS variables such as `--spacing-row` and `--radii-button` and dimension tokens in `tokens.json`. The handoff also lists the values in `DESIGN.md`.
- `typography` exports named roles in all three files. Use `--type-departure-family`, `-size`, `-weight` and `-line-height` for the example above. Only `DESIGN.md` contains the prose `rules`. Each type role needs a single-line family name, positive pixel size, weight from 1 to 1000 and positive unitless line height. Write each rule as one line of plain text.
- Leave out unused groups. Both commands reject unknown palette fields and type role fields before writing files.

## Contract

- Use lowercase names beginning with a letter, followed by letters, digits or hyphens. All three color groups must be present. A semantic and a component token cannot share a name.
- A primitive is an opaque OKLCH triple. Lightness is 0 through 1, chroma is nonnegative, and hue is in degrees from 0 up to 360 exclusive. Colors outside sRGB fail so the compiler never guesses which gamut mapping a display will use.
- Semantic names reference primitives. Components reference semantic names. The [DTCG color format](https://www.designtokens.org/tr/2025.10/color/) keeps aliases intact. In CSS, use `color: var(--component-button-text)` on `background: var(--component-button-fill)`.
- A contrast entry lists kind, foreground and background by semantic or component name. Declare every material pair, including states. Include at least one pair of each kind and cover every component color. The tool computes [linear sRGB luminance](https://www.w3.org/TR/css-color-4/#color-conversion-code) and rejects unrounded ratios below [4.5 for text](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) or [3 for UI boundaries](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html). The text threshold applies even to large type as a project convention.
- The handoff requires nonempty `name`, `direction` and `voice`. Each entry in `omitted` ties a feature to the reason for leaving it out. Omit this field if there are none.
- These checks cover declared solid colors only. Inspect each rendered state separately, especially transparency, overlays and text on photographs.

