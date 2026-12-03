import { existsSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, posix } from "node:path";
import { unescape } from "node:querystring";

import { imageSize } from "image-size";

import type { Alternate } from "./layout.ts";
import type { LinkContext } from "./links.ts";
import { readManual, type PageEntry } from "./manual.ts";
import { pageTitle, renderPage, type RenderedPage } from "./markdown.ts";
import { repositoryFileUrl, type ResolvedOptions } from "./options.ts";
import { routesFor, type Routes } from "./routes.ts";
import { languageOf, type Language } from "./text.ts";

/** A page this language lacks, shown in the language that has it. */
export interface Borrowed extends PageEntry {
  language: Language;
  /** The slug of the page in its own language. */
  origin: string;
  page: RenderedPage;
}

/** The manual in one language. */
export interface Site {
  language: Language;
  /** The language's folder in the docs folder, such as `es/`, or `""`. */
  folder: string;
  routes: Routes;
  pages: PageEntry[];
  rendered: Map<string, RenderedPage>;
  /** The untranslated pages, by the slug each would have in this language. */
  borrowed: Map<string, Borrowed>;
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
  return sites.map(({ language, folder, routes, rendered }) =>
    name === undefined
      ? { language, url: routes.home, translated: true }
      : {
          language,
          url: routes.page(`${folder}${name}`),
          translated: rendered.has(`${folder}${name}`),
        },
  );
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
  docs: string,
): { width: number; height: number } {
  let source: Buffer;
  try {
    source = readFileSync(join(dir, file));
  } catch {
    throw new Error(`folio: the image ${file} is not in ${docs}`);
  }
  const { width, height } = imageSize(source);
  return { width, height };
}

const folderOf = (code: string) => `${code.toLowerCase()}/`;

export function hasFolder(dir: string, code: string): boolean {
  return existsSync(join(dir, folderOf(code)));
}

/** The language written in the docs folder itself: the one with no folder there. */
export function rootLanguage(
  dir: string,
  { languages, docs }: Pick<ResolvedOptions, "languages" | "docs">,
): string {
  const [first, ...others] = languages;
  if (others.length === 0) return first;
  const [root, ...extra] = languages.filter((code) => !hasFolder(dir, code));
  if (root === undefined)
    throw new Error(
      `folio: ${docs}/README.md has no language. Every one of ${languages.join(", ")} has a folder, so move one of them into ${docs}`,
    );
  if (extra.length > 0) {
    const missing = [root, ...extra].map((code) => join(docs, folderOf(code)));
    throw new Error(
      `folio: ${docs} holds one language and each other one needs a folder, but none of these exists: ${missing.join(", ")}`,
    );
  }
  return root;
}

/**
 * The pages of a language, with slugs from the docs folder. A language's
 * folder may hold an index of its own. Without one, its pages follow the docs
 * folder's index, each under its own title.
 */
async function readIndex(
  dir: string,
  folder: string,
  docs: string,
): Promise<PageEntry[]> {
  const index = join(folder, "README.md");
  if (!folder || existsSync(join(dir, index))) {
    const source = await readFile(join(dir, index), "utf8");
    const pages = readManual(source, join(docs, index));
    return pages.map((page) => ({ ...page, slug: `${folder}${page.slug}` }));
  }
  const translated = (await readIndex(dir, "", docs))
    .map((page) => ({ ...page, slug: `${folder}${page.slug}` }))
    .filter(({ slug }) => existsSync(join(dir, `${slug}.md`)));
  if (translated.length === 0)
    throw new Error(
      `folio: ${join(docs, folder)} has no page that ${join(docs, "README.md")} lists`,
    );
  return Promise.all(
    translated.map(async (page) => {
      const source = await readFile(join(dir, `${page.slug}.md`), "utf8");
      return { ...page, title: pageTitle(source) || page.title };
    }),
  );
}

/** A page of the docs folder itself whose address a language or a version takes. */
function checkFolders(pages: PageEntry[], folders: string[], docs: string) {
  for (const { slug } of pages) {
    const folder = folders.find((name) => name && `${slug}/`.startsWith(name));
    if (folder)
      throw new Error(
        `${join(docs, "README.md")}: ${slug}.md is in ${folder}, the folder of a language or a version`,
      );
  }
}

/** A language of a docs folder, before its pages are rendered. */
interface Manual {
  language: Language;
  folder: string;
  pages: PageEntry[];
  sources: Map<string, string>;
}

async function readLanguage(
  dir: string,
  options: ResolvedOptions,
  code: string,
  folder: string,
): Promise<Manual> {
  const pages = await readIndex(dir, folder, options.docs);
  const sources = await Promise.all(
    pages.map(
      async ({ slug }) =>
        [slug, await readFile(join(dir, `${slug}.md`), "utf8")] as const,
    ),
  );
  return {
    language: languageOf(code, options.text),
    folder,
    pages,
    sources: new Map(sources),
  };
}

type Missing = Omit<Borrowed, "page"> & { from: Manual };

/** The pages `manual` lacks, each from the first language that has it. */
function missingFrom(manual: Manual, manuals: Manual[]): Missing[] {
  const found = new Map<string, Missing>();
  for (const from of manuals) {
    for (const entry of from.pages) {
      const slug = `${manual.folder}${entry.slug.slice(from.folder.length)}`;
      if (manual.sources.has(slug) || found.has(slug)) continue;
      const { language } = from;
      found.set(slug, { ...entry, slug, language, origin: entry.slug, from });
    }
  }
  return [...found.values()];
}

/** A docs folder to read. */
export interface Source {
  dir: string;
  /** Its version's folder under `docs/`, such as `1.x/`; `""` for the current one. */
  folder: string;
  /** The date each of its files was last committed. */
  updated: Map<string, string>;
}

/**
 * Reads a docs folder in each of its languages, the default first, and
 * renders every page their indexes list, and the home pages.
 */
export async function loadSites(
  { dir, folder: version, updated }: Source,
  options: ResolvedOptions,
  base: string,
): Promise<[Site, ...Site[]]> {
  const root = rootLanguage(dir, options);
  const read = (code: string) =>
    readLanguage(dir, options, code, code === root ? "" : folderOf(code));
  const [first, ...others] = options.languages;
  const [main, ...rest] = await Promise.all([read(first), ...others.map(read)]);
  const manuals = [main, ...rest];
  const folders = manuals.map(({ folder }) => folder);
  const versions = Object.keys(options.versions).map((name) => `${name}/`);
  checkFolders(
    manuals.find(({ folder }) => !folder)?.pages ?? [],
    [...folders, ...versions],
    options.docs,
  );
  const missing = new Map(
    manuals.map((manual) => [manual, missingFrom(manual, manuals)]),
  );
  const routesIn = (folder: string) =>
    routesFor(base, options.url, {
      folder,
      version,
      main: folder === main.folder,
    });
  const shared = {
    pages: [
      ...manuals.flatMap(({ pages }) => pages),
      ...[...missing.values()].flat(),
    ],
    folders,
    homeUrl: (folder: string) => routesIn(folder).home,
    // An older version has only its docs folder on disk, so a link out of it is trusted.
    hasFile: (file: string) =>
      (version && file.startsWith("../")) ||
      existsSync(join(dir, unescape(file))),
    sourceUrl: (file: string) => repositoryFileUrl(options, "blob", file),
  };

  const load = async (manual: Manual): Promise<Site> => {
    const { language, folder, pages, sources } = manual;
    const routes = routesIn(folder);
    const links: LinkContext = {
      ...shared,
      folder,
      pageUrl: routes.page,
      fileUrl: routes.file,
      siteUrl: routes.site,
    };
    const context = {
      ...links,
      text: language.text,
      imageSize: (file: string) => readImageSize(dir, file, options.docs),
    };
    const rendered = new Map(
      await Promise.all(
        [...sources].map(
          async ([slug, source]) =>
            [slug, await renderPage(source, { ...context, slug })] as const,
        ),
      ),
    );
    const borrowed = new Map(
      await Promise.all(
        (missing.get(manual) ?? []).map(async ({ from, ...entry }) => {
          const page = await renderPage(from.sources.get(entry.origin) ?? "", {
            ...context,
            folders: [from.folder, ...folders],
            text: from.language.text,
            slug: entry.slug,
          });
          return [entry.slug, { ...entry, page }] as const;
        }),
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
    const shown = [
      ...rendered.values(),
      ...[...borrowed.values()].map(({ page }) => page),
      ...(home ? [home] : []),
    ];
    // The description option is written in the default language.
    const summaries = [options.description, home?.summary];
    if (manual !== main) summaries.reverse();
    return {
      language,
      folder,
      routes,
      pages,
      rendered,
      borrowed,
      sources,
      home,
      homeSource,
      description: summaries.find(Boolean) ?? "",
      links,
      files: [...new Set(shown.flatMap((page) => page.files))],
      updated,
    };
  };

  return Promise.all([load(main), ...rest.map(load)]);
}
