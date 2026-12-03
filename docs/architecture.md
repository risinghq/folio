# Architecture

folio turns a `docs/` folder into static HTML when the site builds. The browser
then adds search and the [islands](islands.md).

::: layers From a markdown file to a page

- **Your repository.** folio reads the manual and the facts it would otherwise
  ask you for.
  - `docs/README.md` orders the pages.
  - `package.json` gives the title, version and links.
  - The git history dates each page.
- **The build.** A Vite plugin renders every page, and the dev server renders
  with the same code.
  - `markdown.ts` renders the text, the callouts and these layers.
  - `code.ts` highlights code with Shiki.
  - `layout.ts` sets the page around the article.
  - `search.ts` writes the search index.
- **The static site.** Any static host can serve the files.
  - The HTML pages.
  - A Markdown copy of each page, for agents.
- **The browser.** A page is readable before its script runs. The rest loads
  when the reader gets to it.
  - Search loads when the reader reaches for it.
  - An island loads as the reader nears it.

:::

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
| [`src/links.ts`](../src/links.ts)       | Where a link or an image of a page points.             |
| [`src/layers.ts`](../src/layers.ts)     | The drawing of a layers figure.                        |
| [`src/layout.ts`](../src/layout.ts)     | The HTML document around an article.                   |
| [`src/client`](../src/client)           | The browser script, the islands and the search.        |
| [`theme`](../theme)                     | The stylesheet and its tokens.                         |
