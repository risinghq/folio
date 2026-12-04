import { existsSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, join, posix } from "node:path";
import { unescape } from "node:querystring";

import { imageSize } from "image-size";

import { readAliases } from "./aliases.ts";
import { fileHistory, type FileHistory } from "./checkout.ts";
import { adoptFile, expandIncludes } from "./includes.ts";
import type { Alternate } from "./layout.ts";
import type { LinkContext } from "./links.ts";
import { expandListings } from "./listings.ts";
import {
  linkedPage,
  readManual,
  type PageEntry,
  type Section,
} from "./manual.ts";
import { pageHead, renderPage, type RenderedPage } from "./markdown.ts";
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
  sections: Section[];
  /** The pages of every section, in order, then those only the header links to. */
  pages: PageEntry[];
  rendered: Map<string, RenderedPage>;
  /** The untranslated pages, by the slug each would have in this language. */
  borrowed: Map<string, Borrowed>;
  /** The slug of the page each former address opens. */
  aliases: Map<string, string>;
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
  /** Each file's history, by its path from the docs folder. */
  history: Map<string, FileHistory>;
}

/** The file a page is written in, relative to the docs folder. */
export const fileOf = ({ file, slug }: Pick<PageEntry, "file" | "slug">) =>
  file ?? `${slug}.md`;

/** What `LinkContext.pages` calls the page that a header link opens. */
const pathOf = ({ file, slug }: Pick<PageEntry, "file" | "slug">) =>
  file?.slice(0, -3) ?? slug;

/** The page of a site that a header link's Markdown file opens. */
export function navPage(site: Site, href: string): string | undefined {
  const linked = linkedPage(href, site.folder, "");
  return linked && site.links.pages.get(pathOf(linked));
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

/** Renders every page, or throws one error that lists each page that fails. */
async function renderAll(
  sources: Map<string, string>,
  render: (source: string, slug: string) => Promise<RenderedPage>,
): Promise<Map<string, RenderedPage>> {
  const failures: string[] = [];
  const pages = await Array.fromAsync(sources, async ([slug, source]) => {
    try {
      return [[slug, await render(source, slug)] as const];
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push(`${slug}.md: ${message.replace(/^folio: /, "")}`);
      return [];
    }
  });
  if (failures.length > 0) throw new Error(`folio: ${failures.join("\n")}`);
  return new Map(pages.flat());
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
 * The sections of a language. Its folder may hold an index of its own. Without
 * one, its pages follow the docs folder's indexes, each under its own title.
 * An older version has only its docs folder on disk, so it leaves out the files
 * outside it.
 */
function readSections(
  dir: string,
  folder: string,
  docs: string,
  version: string,
): Section[] {
  const read = (file: string) => readFileSync(join(dir, file), "utf8");
  const index = join(docs, "README.md");
  if (!folder || existsSync(join(dir, folder, "README.md"))) {
    const title = (page: PageEntry) =>
      version && page.file ? undefined : page.title;
    const sections = readManual({ read, title }, folder, docs);
    if (sections.length === 0)
      throw new Error(
        `${join(docs, folder, "README.md")} has no list of pages`,
      );
    return sections;
  }
  const sections = readManual(
    {
      read: (file) => read(file.slice(folder.length)),
      title: ({ slug, title }) =>
        existsSync(join(dir, `${slug}.md`))
          ? pageHead(read(`${slug}.md`)).title || title
          : undefined,
      follows: true,
    },
    folder,
    docs,
  );
  if (sections.length === 0)
    throw new Error(
      `folio: ${join(docs, folder)} has no page that ${index} lists`,
    );
  return sections;
}

/** The pages of a language that the header links to and no index lists. */
function headerPages(
  dir: string,
  folder: string,
  { nav }: ResolvedOptions,
  listed: PageEntry[],
  version: string,
): PageEntry[] {
  const found = new Map<string, PageEntry>();
  for (const { href } of nav) {
    const linked = linkedPage(href, folder, "");
    if (!linked || /(?:^|\/)(?:README|index)$/.test(linked.slug)) continue;
    const { slug } = linked;
    if (listed.some((page) => pathOf(page) === pathOf(linked))) continue;
    // A translation is always in its language's folder.
    const page = folder ? { slug } : linked;
    const path = join(dir, fileOf(page));
    if ((version && page.file) || !existsSync(path)) continue;
    const title = pageHead(readFileSync(path, "utf8")).title || slug;
    found.set(slug, { ...page, title, alone: true });
  }
  return [...found.values()];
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
  sections: Section[];
  pages: PageEntry[];
  sources: Map<string, string>;
  homeSource?: string;
}

async function readLanguage(
  dir: string,
  options: ResolvedOptions,
  code: string,
  folder: string,
  version: string,
): Promise<Manual> {
  const sections = readSections(dir, folder, options.docs, version);
  const listed = sections.flatMap((section) => section.pages);
  const pages = [
    ...listed,
    ...headerPages(dir, folder, options, listed, version),
  ];
  // A file that a language's folder lacks is included from the docs folder.
  const included = (file: string) => {
    const path = [folder, ""]
      .map((each) => join(dir, each, file))
      .find(existsSync);
    return path && readFileSync(path, "utf8");
  };
  const include = (slug: string, source: string) =>
    expandIncludes(source, `${slug.slice(folder.length)}.md`, included);
  const texts = new Map(
    await Promise.all(
      pages.map(async (page) => {
        const { slug, file } = page;
        const source = await readFile(join(dir, fileOf(page)), "utf8");
        const own = file
          ? adoptFile(source, file, slug, options.docsPath, (image) =>
              repositoryFileUrl(options, "raw", image),
            )
          : source;
        return [slug, include(slug, own)] as const;
      }),
    ),
  );
  const list = (slug: string, source: string) =>
    expandListings(source, slug, folder, sections, texts);
  const home = `${folder}index`;
  const homeText = await readOptional(join(dir, `${home}.md`));
  return {
    language: languageOf(code, options.text),
    folder,
    sections,
    pages,
    sources: new Map(
      [...texts].map(([slug, text]) => [slug, list(slug, text)]),
    ),
    homeSource:
      homeText === undefined ? undefined : list(home, include(home, homeText)),
  };
}

/** The page each path of a link opens: a page's own, or a section's first. */
function pagePaths(manuals: Manual[], missing: Missing[]): Map<string, string> {
  const sections = manuals
    .flatMap((manual) => manual.sections)
    .filter(({ title }) => title !== undefined);
  return new Map([
    ...sections.map(({ folder, pages }): [string, string] => [
      `${folder}README`,
      pages[0]?.slug ?? "",
    ]),
    ...[...manuals.flatMap(({ pages }) => pages), ...missing].map(
      ({ slug }): [string, string] => [slug, slug],
    ),
  ]);
}

/** The page in `folder`'s language that each file outside the docs folder opens. */
function outerPaths(manuals: Manual[], folder: string): [string, string][] {
  return manuals.flatMap((manual) =>
    manual.pages.flatMap(({ file, slug }): [string, string][] =>
      file
        ? [[pathOf({ file, slug }), folder + slug.slice(manual.folder.length)]]
        : [],
    ),
  );
}

/** A history with that of the pages written outside the docs folder. */
function withOuterFiles(
  history: Map<string, FileHistory>,
  dir: string,
  manuals: Manual[],
): Map<string, FileHistory> {
  const all = new Map(history);
  for (const { file } of manuals.flatMap(({ pages }) => pages)) {
    if (!file || all.has(file)) continue;
    const name = posix.basename(file);
    const found = fileHistory(join(dir, dirname(file)), "HEAD", name).get(name);
    if (found) all.set(file, found);
  }
  return all;
}

/** A header link to a file that is no page. */
function checkNav({ nav, docs }: ResolvedOptions, pages: Map<string, string>) {
  for (const { href } of nav) {
    const page = linkedPage(href);
    if (page && !pages.has(pathOf(page)))
      throw new Error(
        `folio: nav links to ${href}, which is no page of ${docs}`,
      );
  }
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
  history: Map<string, FileHistory>;
}

/**
 * Reads a docs folder in each of its languages, the default first, and
 * renders every page their indexes list, and the home pages.
 */
export async function loadSites(
  { dir, folder: version, history: inDocs }: Source,
  options: ResolvedOptions,
  base: string,
): Promise<[Site, ...Site[]]> {
  const root = rootLanguage(dir, options);
  const read = (code: string) =>
    readLanguage(
      dir,
      options,
      code,
      code === root ? "" : folderOf(code),
      version,
    );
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
  const aliases = readAliases(manuals, [...folders, ...versions]);
  const missing = new Map(
    manuals.map((manual) => [manual, missingFrom(manual, manuals)]),
  );
  const routesIn = (folder: string) =>
    routesFor(base, options.url, {
      folder,
      version,
      main: folder === main.folder,
    });
  const history = withOuterFiles(inDocs, dir, manuals);
  const paths = pagePaths(manuals, [...missing.values()].flat());
  const pagesFrom = (folder: string) =>
    new Map([...paths, ...outerPaths(manuals, folder)]);
  if (!version) checkNav(options, pagesFrom(""));
  const shared = {
    folders,
    homeUrl: (folder: string) => routesIn(folder).home,
    // An older version has only its docs folder on disk, so a link out of it is trusted.
    hasFile: (file: string) =>
      (version && file.startsWith("../")) ||
      existsSync(join(dir, unescape(file))),
    sourceUrl: (file: string) => repositoryFileUrl(options, "blob", file),
  };

  const load = async (manual: Manual): Promise<Site> => {
    const { language, folder, sections, sources, homeSource } = manual;
    const routes = routesIn(folder);
    const links: LinkContext = {
      ...shared,
      pages: pagesFrom(folder),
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
    const rendered = await renderAll(sources, (source, slug) =>
      renderPage(source, { ...context, slug }),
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
    const homeSlug = posix.join(folder, "index");
    const homes = new Map(
      homeSource === undefined ? [] : [[homeSlug, homeSource]],
    );
    const home = (
      await renderAll(homes, (source, slug) =>
        renderPage(source, { ...context, slug, actions: true }),
      )
    ).get(homeSlug);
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
      sections,
      pages: manual.pages,
      rendered,
      borrowed,
      aliases: new Map(
        [...aliases].map(([old, name]) => [`${folder}${old}`, folder + name]),
      ),
      sources,
      home,
      homeSource,
      description: summaries.find(Boolean) ?? "",
      links,
      files: [...new Set(shown.flatMap((page) => page.files))],
      history,
    };
  };

  return Promise.all([load(main), ...rest.map(load)]);
}
