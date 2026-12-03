# Build and host

`bun run docs:build` writes a static site to `.folio/`:

```text
.folio/
  index.html
  404.html
  docs/getting-started.html
  docs/getting-started/index.html
  docs/getting-started.md
  docs/images/...
  index.md
  llms.txt
  llms-full.txt
  assets/...
  assets/search-<hash>.json
  favicon.svg
  og/index.png
  og/docs/getting-started.png
  sitemap.xml
  robots.txt
  _headers
  .nojekyll
```

The `og/` cards, `sitemap.xml` and `robots.txt` need the site's
[`url`](options.md). The `.md` and `llms` files are for agents; see
[Pages for agents](agents.md). `favicon.svg` is the header's mark in the theme's
accent, and every page links it as its tab icon.

With a [`logo`](options.md), the logo replaces the accent square in the header
and on the cards, and `favicon.svg` is a copy of it. The build also draws
`favicon.ico` at 32 pixels and `apple-touch-icon.png` at 180, with the logo
centred on a transparent square. The header shows the logo as it is. A logo that
changes colour with `prefers-color-scheme` follows the reader's system setting,
not the site's light and dark switch. The ICO, the PNG and the cards draw the
logo with its styles outside any media query.

A Vite project with its own `public/favicon.svg`, `favicon.ico` or
`apple-touch-icon.png` keeps that file instead.

Each page is written twice, as `docs/<slug>.html` and `docs/<slug>/index.html`,
so `docs/<slug>` opens on a host that maps either form. Every other path should
serve `404.html`, which lists the manual's pages. A project with its own Vite
config runs `vite build`, which writes the same files to Vite's `outDir`.

## Preview the build

```sh
bun run docs:preview
```

The preview serves the built files the way a static host does, including the 404
page.

## A site under a path

Pass the site's address with `--url` when it is not at the root of its domain.
folio keeps every link and asset under the address's path:

```sh
bunx folio build --url https://example.com/my-package/
```

`--base /my-package/` sets the path alone. With a Vite config, set Vite's `base`
and folio's [`url`](options.md) instead.

## GitHub Pages

In the repository's settings, under Pages, set the source to GitHub Actions. Add
this workflow as `.github/workflows/docs.yml`, with your default branch:

```yaml
name: docs
on:
  push:
    branches: [main]

permissions:
  contents: read
  pages: write
  id-token: write

jobs:
  deploy:
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deploy.outputs.page_url }}
    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 0
      - uses: oven-sh/setup-bun@v2
      - run: bun install --frozen-lockfile
      - id: pages
        uses: actions/configure-pages@v6
      - run: bunx folio build --url "${{ steps.pages.outputs.base_url }}"
      - uses: actions/upload-pages-artifact@v5
        with:
          path: .folio
      - id: deploy
        uses: actions/deploy-pages@v5
```

`configure-pages` knows the site's address, so the same workflow works for
`owner.github.io/repo` and for a custom domain. `fetch-depth: 0` fetches the
history each page's last updated date comes from.

## Vercel

Import the repository and set the build command to `folio build`. Vercel runs
the package's `build` script otherwise, which builds the package. Leave the
output directory empty.

On Vercel, the build also writes `.vercel/output/`, which Vercel deploys. It
holds the site with its routes: clean page addresses, the 404 page, a year's
cache for `assets/`, and Markdown for agents that ask for it. The site's address
and repository come from Vercel when `package.json` names none.

Vercel clones only the latest commits, so pages there show no last updated date.

## Cloudflare

On Cloudflare Workers, serve the folder as static assets with
`not_found_handling` set to `404-page`. folio's own site does this in
[`site/wrangler.jsonc`](https://github.com/risinghq/folio/blob/master/site/wrangler.jsonc).

## Search engines

`sitemap.xml` lists the home page and every manual page by full address.
`robots.txt` points crawlers at it. Crawlers read `robots.txt` only at the root
of a domain, so a site under a `--base` path gets none. `404.html` asks search
engines not to index it. A Vite project with its own `public/sitemap.xml` or
`public/robots.txt` keeps that file instead.

## Page changes

Cloudflare and Netlify read `_headers`, which tells browsers to keep the hashed
files in `assets/` for a year. A Vite project with its own `public/_headers`
keeps that file instead. The Vercel output sets the same header. GitHub Pages
sets its own and offers no way to change it.

Each page prerenders a link when the reader hovers over it, so the next page
appears as soon as they click. Browsers without speculation rules prefetch the
page instead. A page change cross-fades where the browser supports view
transitions and the reader allows motion.
