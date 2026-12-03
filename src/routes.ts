/** The routes of the manual in one language, under Vite's `base`. */
export interface Routes {
  /** The site's root, which every language shares. */
  root: string;
  /** The home page in this language. */
  home: string;
  page: (slug: string) => string;
  /** A file of the docs folder, such as an image. */
  file: (path: string) => string;
  /** A page's social card, or the home page's with no slug. */
  card: (slug?: string) => string;
  /** A page's Markdown file for agents, or the home page's with no slug. */
  markdown: (slug?: string) => string;
  /** The index of the manual for agents, `llms.txt`. */
  llms: string;
  /** Every page of the manual in one file, `llms-full.txt`. */
  llmsFull: string;
  /** The dev server's search index. It is built on each request, so it has no hash. */
  search: string;
  /** A path as a full URL, or none when the site's address is unknown. */
  absolute: (path: string) => string | undefined;
}

/**
 * A slug is a path in the docs folder, so it already carries its language's
 * `folder`, such as `es/`. The default language has none.
 */
export function routesFor(base: string, url?: string, folder = ""): Routes {
  const root = base.endsWith("/") ? base : `${base}/`;
  const own = folder ? `${root}docs/${folder}` : root;
  const home = folder ? folder.slice(0, -1) : undefined;
  const page = (slug: string) => `${root}docs/${slug}`;
  return {
    root,
    home: home ? page(home) : root,
    page,
    file: page,
    card: (slug = home) =>
      slug ? `${root}og/docs/${slug}.png` : `${root}og/index.png`,
    markdown: (slug = home) =>
      slug ? `${root}docs/${slug}.md` : `${root}index.md`,
    llms: `${own}llms.txt`,
    llmsFull: `${own}llms-full.txt`,
    search: `${own}search.json`,
    absolute: (path) => (url ? new URL(path, url).href : undefined),
  };
}
