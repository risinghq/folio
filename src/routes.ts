/** The routes of the manual in one language and version, under Vite's `base`. */
export interface Routes {
  /** The site's root, which every language and version shares. */
  root: string;
  /** The home page in this language and version. */
  home: string;
  page: (slug: string) => string;
  /** A file of the docs folder, such as an image. */
  file: (path: string) => string;
  /** A path of the site. */
  site: (path: string) => string;
  /** A page's social card, or the home page's with no slug. */
  card: (slug?: string) => string;
  /** A page's Markdown file for agents, or the home page's with no slug. */
  markdown: (slug?: string) => string;
  /** The index of this version's manual for agents, `llms.txt`. */
  llms: string;
  /** Every page of this version's manual in one file, `llms-full.txt`. */
  llmsFull: string;
  /** The dev server's search index. It is built on each request, so it has no hash. */
  search: string;
  /** A path as a full URL, or none when the site's address is unknown. */
  absolute: (path: string) => string | undefined;
}

export interface RoutesOf {
  /** The language's folder in the docs folder, such as `es/`, if it has one. */
  folder?: string;
  /** The folder an older version's docs folder is served in, such as `1.x/`. */
  version?: string;
  /** Whether this is the default language, whose home page is the site's. */
  main?: boolean;
}

/** A slug is a path in the docs folder, so it already carries its language's folder. */
export function routesFor(
  base: string,
  url?: string,
  { folder = "", version = "", main = true }: RoutesOf = {},
): Routes {
  const root = base.endsWith("/") ? base : `${base}/`;
  const docs = `${root}docs/${version}`;
  const file = (path: string) => `${docs}${path}`;
  // A folder's index.md opens at the folder. The language's own is the home page.
  const page = (slug: string) =>
    file(slug === `${folder}index` ? slug : slug.replace(/\/index$/, ""));
  const isSiteHome = main && !version;
  const agents = version ? docs : root;
  const home = isSiteHome ? root : page(folder).slice(0, -1);
  return {
    root,
    home,
    page,
    file,
    site: (path) => `${root}${path}`,
    card: (slug) => {
      if (slug) return `${root}og/docs/${slug}.png`;
      const name = isSiteHome ? "index" : `docs/${folder}`.slice(0, -1);
      return `${root}og/${name}.png`;
    },
    markdown: (slug) => {
      if (slug) return `${page(slug)}.md`;
      return isSiteHome ? `${root}index.md` : `${home}.md`;
    },
    llms: `${agents}llms.txt`,
    llmsFull: `${agents}llms-full.txt`,
    search: `${docs}${folder}search.json`,
    absolute: (path) => (url ? new URL(path, url).href : undefined),
  };
}
