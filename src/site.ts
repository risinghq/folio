import { existsSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, posix } from "node:path";
import { unescape } from "node:querystring";

import { imageSize } from "image-size";

import { commitDates } from "./checkout.ts";
import type { Alternate, Untranslated } from "./layout.ts";
import type { LinkContext } from "./links.ts";
import { readManual, type PageEntry } from "./manual.ts";
import { renderPage, type RenderedPage } from "./markdown.ts";
import { repositoryFileUrl, type ResolvedOptions } from "./options.ts";
import { routesFor, type Routes } from "./routes.ts";
import { languageOf, type Language } from "./text.ts";

/** The manual in one language. */
export interface Site {
  language: Language;
  /** The language's folder in the docs folder, such as `es/`; `""` for the default. */
  folder: string;
  routes: Routes;
  pages: PageEntry[];
  rendered: Map<string, RenderedPage>;
  /** Each manual page's markdown, by slug. */
  sources: Map<string, string>;
  /** The folder's `index.md`: the home page, when it exists. */
  home?: RenderedPage;
  homeSource?: string;
  /** The home page's meta description. */
  description: string;
  /** How a link on any of the pages resolves. */
  links: LinkContext;
  /** Every docs folder file a page or the home page shows. */
  files: string[];
  /** The date, `YYYY-MM-DD`, each docs folder file was last committed. */
  updated: Map<string, string>;
}

/** Where a page, or the home page with no slug, is in each language. */
export function alternatesOf(
  sites: Site[],
  site: Site,
  slug?: string,
): Alternate[] {
  const name = slug?.slice(site.folder.length);
  return sites.map(({ language, folder, routes, rendered }) => {
    if (name === undefined)
      return { language, url: routes.home, translated: true };
    const own = `${folder}${name}`;
    return rendered.has(own)
      ? { language, url: routes.page(own), translated: true }
      : { language, url: routes.home, translated: false };
  });
}

/** The pages the default language has and `site` lacks. */
export function untranslatedIn(
  [main]: [Site, ...Site[]],
  site: Site,
): Untranslated {
  const pages =
    site === main
      ? []
      : main.pages.filter(
          ({ slug }) => !site.rendered.has(`${site.folder}${slug}`),
        );
  return { language: main.language, pages };
}

async function readOptional(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
}

function readImageSize(
  dir: string,
  file: string,
): { width: number; height: number } {
  let source: Buffer;
  try {
    source = readFileSync(join(dir, file));
  } catch {
    throw new Error(`folio: the image ${file} is not in ${dir}`);
  }
  const { width, height } = imageSize(source);
  return { width, height };
}

/** The pages a language's index lists, with slugs from the docs folder. */
async function readIndex(
  root: string,
  docs: string,
  folder: string,
): Promise<PageEntry[]> {
  const index = join(docs, folder, "README.md");
  const pages = readManual(await readFile(join(root, index), "utf8"), index);
  return pages.map((page) => ({ ...page, slug: `${folder}${page.slug}` }));
}

/** A default language page that stands where another language's folder is. */
function checkFolders(pages: PageEntry[], folders: string[], docs: string) {
  for (const { slug } of pages) {
    const folder = folders.find((name) => name && `${slug}/`.startsWith(name));
    if (folder)
      throw new Error(
        `${join(docs, "README.md")}: ${slug}.md is in the language folder ${folder}`,
      );
  }
}

/**
 * Reads the docs folder in each of its languages, the default first, and
 * renders every page their indexes list, and the home pages.
 */
export async function loadSites(
  root: string,
  options: ResolvedOptions,
  base: string,
): Promise<[Site, ...Site[]]> {
  const dir = join(root, options.docs);
  const folders = options.languages.map((code, i) =>
    i === 0 ? "" : `${code.toLowerCase()}/`,
  );
  const indexes = await Promise.all(
    folders.map((folder) => readIndex(root, options.docs, folder)),
  );
  checkFolders(indexes[0] ?? [], folders, options.docs);
  const updated = commitDates(dir);
  const shared = {
    pages: indexes.flat(),
    folders: folders.filter(Boolean),
    hasFile: (file: string) => existsSync(join(dir, unescape(file))),
    sourceUrl: (file: string) => repositoryFileUrl(options, "blob", file),
  };

  const load = async (code: string, i: number): Promise<Site> => {
    const folder = folders[i] ?? "";
    const pages = indexes[i] ?? [];
    const language = languageOf(code, options.text);
    const routes = routesFor(base, options.url, folder);
    const links: LinkContext = {
      ...shared,
      folder,
      pageUrl: routes.page,
      fileUrl: routes.file,
      siteUrl: (path) => `${routes.root}${path}`,
    };
    const context = {
      ...links,
      text: language.text,
      imageSize: (file: string) => readImageSize(dir, file),
    };
    const sources = new Map(
      await Promise.all(
        pages.map(
          async ({ slug }) =>
            [slug, await readFile(join(dir, `${slug}.md`), "utf8")] as const,
        ),
      ),
    );
    const rendered = new Map(
      await Promise.all(
        [...sources].map(
          async ([slug, source]) =>
            [slug, await renderPage(source, { ...context, slug })] as const,
        ),
      ),
    );
    const homeSource = await readOptional(join(dir, folder, "index.md"));
    const home =
      homeSource === undefined
        ? undefined
        : await renderPage(homeSource, {
            ...context,
            slug: posix.join(folder, "index"),
            actions: true,
          });
    const shown = [...rendered.values(), ...(home ? [home] : [])];
    // The description option is written in the default language.
    const summaries = [options.description, home?.summary];
    if (folder) summaries.reverse();
    return {
      language,
      folder,
      routes,
      pages,
      rendered,
      sources,
      home,
      homeSource,
      description: summaries.find(Boolean) ?? "",
      links,
      files: [...new Set(shown.flatMap((page) => page.files))],
      updated,
    };
  };

  const [first, ...rest] = options.languages;
  return Promise.all([
    load(first, 0),
    ...rest.map((code, i) => load(code, i + 1)),
  ]);
}
