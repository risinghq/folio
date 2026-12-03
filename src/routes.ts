/** The routes of the manual in one language and version, under Vite's `base`. */
export interface Routes {
  /** The site's root, which every language and version shares. */
  root: string;
  /** The home page in this language and version. */
  home: string;
  page: (slug: string) => string;
  /** A file of the docs folder, such as an image. */
  file: (path: string) => string;
  /** A path of the site. The empty path is this version's home page. */
  site: (path: string) => string;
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
 * `folder`, such as `es/`. The default language has none. An older version's
 * docs folder is served whole in its own folder, such as `1.x/`.
 */
export function routesFor(
  base: string,
  url?: string,
  folder = "",
  version = "",
): Routes {
  const root = base.endsWith("/") ? base : `${base}/`;
  const docs = `${root}docs/${version}`;
  const own = version || folder ? `${docs}${folder}` : root;
  const page = (slug: string) => `${docs}${slug}`;
  const home = own === root ? root : own.slice(0, -1);
  const homeSlug = folder ? folder.slice(0, -1) : undefined;
  return {
    root,
    home,
    page,
    file: page,
    site: (path) =>
      path || !version ? `${root}${path}` : docs.replace(/\/$/, ""),
    card: (slug = homeSlug) =>
      slug ? `${root}og/docs/${slug}.png` : `${root}og/index.png`,
    markdown: (slug) => {
      if (slug) return `${page(slug)}.md`;
      return own === root ? `${root}index.md` : `${home}.md`;
    },
    llms: `${own}llms.txt`,
    llmsFull: `${own}llms-full.txt`,
    search: `${own}search.json`,
    absolute: (path) => (url ? new URL(path, url).href : undefined),
  };
}
