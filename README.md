<a href="https://rising.sh"><picture><source media="(prefers-color-scheme: dark)" srcset="https://rising.sh/brand/rising-sh-dark.svg"><img alt="rising.sh" src="https://rising.sh/brand/rising-sh-light.svg" height="28"></picture></a>

# folio

[![npm](https://img.shields.io/npm/v/@risinghq/folio)](https://www.npmjs.com/package/@risinghq/folio)
[![ci](https://github.com/risinghq/folio/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/risinghq/folio/actions/workflows/ci.yml)

A documentation site from your repository's `docs/` folder, built with Vite and
Solid. [Read the manual](https://opensource.rising.sh/folio/), which is a folio
site.

- **Static pages.** Each markdown page is HTML, and a page change is prerendered
  on hover.
- **Live demos.** A page mounts a Solid component where it needs one, and loads
  its code as the reader nears it.
- **Search.** It runs in the browser and loads nothing until the reader reaches
  for it.
- **Code.** Every Shiki language, diffs, highlighted lines and tabs.
- **Layers.** A list becomes a drawing of your architecture that readers can
  click through.
- **Languages.** A folder per translation, with its own search and a menu to
  switch.
- **Versions.** The manual of an older release, read from its git tag.
- **Agents.** Each page is also served as Markdown, with an `llms.txt`.
- **Your theme.** One accent colour, a font name and a logo set the pages, the
  icons and the social cards.

## Install

```sh
bun add -d @risinghq/folio
bunx folio init     # docs/README.md, docs/index.md and the docs:* scripts
bun run docs:dev    # serve the site while editing
```

`docs/README.md` orders the pages in its first list:

```md
- [Getting started](getting-started.md)
```

The title, version and GitHub link come from `package.json`.

A project with its own Vite config adds the `folio()` plugin instead.

## Links

- [Getting started](https://opensource.rising.sh/folio/docs/getting-started)
- [Development and releases](docs/development.md)
