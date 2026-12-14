# Color swatches for Buzz

A Buzz plugin that renders inline color swatches in messages: a pill with a circular color chip and a label, styled like inline code. It works in prose, lists and Markdown table cells.

```text
{{swatch #3a7bd5}}                   chip + the hex
{{swatch #0000000d black-a5}}        chip + a label
{{swatch #0000000d on #1c1c1c}}      chip drawn over a backdrop color
```

- Colors: `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`. Translucent colors sit on a checkerboard unless a backdrop is given with `on`.
- Brackets around a part are ignored, so `{{swatch #ccc [gray-1]}}` works too.
- Hover or focus a swatch to see the color as HEX, RGB, HSL, HSV and OKLCH.
- Anything that doesn't parse stays as plain text. Links and inline code are left alone.

Viewers without the plugin see the raw `{{swatch …}}` text.

## Install

In Buzz, open **Settings → Plugins → Manage plugins → Add** and give it this repository, `raunaqgupta/buzz-color-swatch-plugin`.
