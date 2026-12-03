folio 0.1.0 is out.

It comes one day after 0.0.2 and is the largest release so far. One change can
stop your build: a link to a page that does not exist now fails it.

```sh
bun add -d @risinghq/folio@0.1.0
```

A manual can now be in several languages and keep its older versions. Name them
in `package.json`:

```json
{
  "folio": {
    "languages": ["en", "es"],
    "versions": { "1.x": "v1.9.0" }
  }
}
```

Spanish pages go in `docs/es/`, and the old version comes from the git tag, so
there is no copy to keep. The menus in the header open the same page in another
language or version. When that page does not exist there, the reader gets the
original text or a link to the newest version that has it.
[folio's own manual](https://opensource.rising.sh/folio/docs/es/getting-started)
is in Spanish too.

Readers can search the whole manual with `/` or Ctrl+K. The search index loads
only when they use it. Pages also show the date of their last commit.

A `theme` option sets the accent color, the fonts and a stylesheet of your own.
One accent color is enough: folio adjusts it for the light and the dark theme.

`::: layers` draws a list as a stack of plates, for an architecture page. Code
blocks can mark lines and sit in tabs with `::: code-group`.

`folio build` writes what Vercel deploys, and `--url` sets the address for
GitHub Pages. Files in `docs/public/` are served from the site's root. The rest
is fixes and dependency updates.

## Breaking changes

A link to a path the site does not serve used to build. Now the build fails and
names the page and the link:

```text
docs/getting-started.md: nothing to serve at /changelog
```

Fix the link, or add the file it points to:

```md
<!-- docs/getting-started.md -->

[Changelog](/changelog)
```

```text
docs/public/changelog.html
```

A project with its own Vite config puts the file in `public/`.

## Known problems

- folio does not tell you when a translation is older than its original.

## What to do

Upgrade and run your docs build. Report problems at
https://github.com/risinghq/folio/issues.
