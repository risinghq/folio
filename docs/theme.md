# Theme

The `theme` option sets the site's accent color and fonts:

```json
{
  "folio": {
    "theme": {
      "accent": "#3b82f6",
      "font": "inter",
      "mono": "jetbrains-mono"
    }
  }
}
```

Each field is optional.

## Accent

`accent` takes any CSS color. folio darkens it on the light theme and lightens
it on the dark one until it reads as text, so one color is enough. The tab icon,
the social cards and code keywords follow it.

To choose both colors yourself, pass a pair, which folio uses as given:

```json
{ "accent": { "light": "#1d4ed8", "dark": "#93c5fd" } }
```

## Fonts

`font` sets the text and `mono` the code. Each is the name of a variable font
from [Fontsource](https://fontsource.org), installed in your project:

```sh
bun add -d @fontsource-variable/inter @fontsource-variable/jetbrains-mono
```

The build serves the files from your site and preloads them. Social cards keep
Figtree.

## Your own stylesheet

`css` names a stylesheet, relative to the Vite root, that loads after folio's.
Use it to change any other token:

```json
{ "folio": { "theme": { "css": "docs/theme.css" } } }
```

```css
:root {
  --bg: oklch(0.15 0.01 260);
  --r-md: 4px;
}
:root[data-theme="light"] {
  --bg: white;
}
```

`:root` holds the dark theme and every token both themes share. The light theme
sets its colors again, so a color you change needs a value in both.
[`theme/tokens.css`](https://github.com/risinghq/folio/blob/master/theme/tokens.css)
lists the tokens.

For a font that is not on Fontsource, set `font` to `false`, which stops folio
loading Figtree, and declare yours in the stylesheet:

```css
@font-face {
  font-family: "Brand Sans";
  src: url("./brand-sans.woff2") format("woff2");
}
:root {
  --font: "Brand Sans", sans-serif;
}
```
