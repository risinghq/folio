folio 0.0.2 is out.

```sh
bun add -d @risinghq/folio@0.0.2
```

- A `logo` option takes an SVG file. It becomes the header's brand mark, the
  mark on the social cards, `favicon.svg`, a 32 px `favicon.ico` and a 180 px
  `apple-touch-icon.png`. Without one, every page links the accent square as its
  tab icon.
- The build writes each page as Markdown, plus `llms.txt` and `llms-full.txt`.
  Each manual page has Copy as Markdown and View as Markdown. A request with
  `Accept: text/markdown` gets the Markdown from the same URL, and
  `@risinghq/folio/negotiate` exports that choice for other hosts.
- A `##` heading in `docs/README.md` groups the pages under it. A page may sit
  in a folder, such as `docs/guide/writing.md`.
- Frontmatter `title` and `description` stand in for a missing heading and first
  paragraph. GitHub alerts and `:::` containers become callouts, and
  ` ```ts [vite.config.ts] ` labels a code block with its file.
- In a monorepo, `docsPath` and `repository` come from the git checkout, and a
  `package` option lets a site package document another workspace package. The
  header links the npm package; `npm: false` turns that off.
- Prose styles stop at an island's edge. `vite build` fails when a page places
  an island the islands module does not export. An island on the last line of
  `docs/index.md` sits beside the home text on a wide screen.
