# Contributing

folio uses the Bun and Node versions in `mise.toml`.

```sh
bun install
bun run check
```

`check` runs oxlint and oxfmt, the typecheck, the package build and the tests.
`bun run fix` applies the linter's and formatter's fixes.

## Files

| File                                    | Owns                                                   |
| --------------------------------------- | ------------------------------------------------------ |
| [`src/plugin.ts`](../src/plugin.ts)     | The Vite plugin: the dev server and the emitted files. |
| [`src/cli.ts`](../src/cli.ts)           | The `folio` command, for a package with no Vite app.   |
| [`src/options.ts`](../src/options.ts)   | The options and their defaults.                        |
| [`src/checkout.ts`](../src/checkout.ts) | What git and CI say about the repository.              |
| [`src/hosts.ts`](../src/hosts.ts)       | The files and routes a host needs.                     |
| [`src/manual.ts`](../src/manual.ts)     | The order and groups of the pages.                     |
| [`src/site.ts`](../src/site.ts)         | The pages of each language, read and rendered.         |
| [`src/versions.ts`](../src/versions.ts) | The older manuals, read from git.                      |
| [`src/routes.ts`](../src/routes.ts)     | The address of each page and file.                     |
| [`src/text.ts`](../src/text.ts)         | The words around a page, by language.                  |
| [`src/markdown.ts`](../src/markdown.ts) | Markdown to HTML.                                      |
| [`src/code.ts`](../src/code.ts)         | Highlighted code.                                      |
| [`src/links.ts`](../src/links.ts)       | Where a link or an image of a page points.             |
| [`src/layers.ts`](../src/layers.ts)     | The drawing of a layers figure.                        |
| [`src/layout.ts`](../src/layout.ts)     | The HTML document around an article.                   |
| [`src/search.ts`](../src/search.ts)     | The search index.                                      |
| [`src/client`](../src/client)           | The browser script, the islands and the search.        |
| [`theme`](../theme)                     | The stylesheet and its tokens.                         |

## The manual

`docs/` is for people who use folio. What only a contributor needs goes here.

A page has a Spanish translation in `docs/es/` under the same file name. Change
both in one pull request.

The `site` folder builds the manual with folio's own source:

```sh
bun run site          # serve it while editing
bun run build:site    # build the package, then the site into site/dist/folio
```

`.github/workflows/site.yml` builds the site on every pull request and deploys
it to opensource.rising.sh/folio/ on a push to `master`.

opensource.rising.sh hosts every risinghq package, each under its own path. The
host belongs to the `rising-opensource` Worker, which serves the package index.
`site/wrangler.jsonc` gives the `folio-site` Worker the route
`opensource.rising.sh/folio*`, which takes precedence over that Worker's custom
domain. `site/base.ts` holds the path; change it together with the route. The
build writes the pages to `site/dist/folio/` and moves `_headers` to
`site/dist/`, the only place Cloudflare reads it.

## Release

1. Set `version` in `package.json`.
2. Add the last release to `versions` in `site/vite.config.ts`.
3. Start `.github/release-notes.md` with `folio X.Y.Z is out.`
4. Merge, then push the tag `vX.Y.Z`.

The release workflow refuses a tag that does not match `package.json`. It checks
the package and packs it. It installs the tarball in an empty project, runs
`folio init` and builds the starter site. Then it publishes the tarball to npm
as `@risinghq/folio` and attaches it to the tag's GitHub release.

The workflow publishes through npm trusted publishing, with no stored token. It
skips a version npm already has.
