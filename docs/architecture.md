# Architecture

folio turns a `docs/` folder into static HTML when the site builds. The browser
then adds search and the [islands](islands.md).

::: layers From a markdown file to a page

- **Your repository.** folio reads the manual and the facts it would otherwise
  ask you for.
  - `docs/README.md` orders the pages.
  - `package.json` gives the title, version and links.
  - The git history dates each page and names its authors.
- **The build.** A Vite plugin renders every page, and the dev server renders
  with the same code.
  - Markdown becomes an article, with its callouts and figures.
  - Shiki highlights the code.
  - Every section goes into the search index.
- **The static site.** Any static host can serve the files.
  - The HTML pages.
  - A Markdown copy of each page, for agents.
- **The browser.** A page is readable before its script runs. The rest loads
  when the reader gets to it.
  - Search loads when the reader reaches for it.
  - An island loads as the reader nears it.

:::
