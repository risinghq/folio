import { existsSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, extname, isAbsolute, join, posix, resolve } from "node:path";
import { unescape } from "node:querystring";

import type { Plugin, ResolvedConfig, Rolldown, ViteDevServer } from "vite";

import { agentFiles } from "./agents.ts";
import { redirectPage } from "./aliases.ts";
import { renderCards } from "./cards.ts";
import { readCheckout } from "./checkout.ts";
import { creditsOf } from "./credits.ts";
import { cacheHeaders, vercelRoutes, writeVercelOutput } from "./hosts.ts";
import { iconFiles, iconLinks, logoUri, readLogo, type Logo } from "./icons.ts";
import { exportedIslands, missingIslands } from "./island-names.ts";
import { absentPage, homePage, manualPage, notFoundPage } from "./layout.ts";
import type { RenderedPage } from "./markdown.ts";
import { markdownPath, pageRoute, prefersMarkdown } from "./negotiate.ts";
import {
  resolveOptions,
  type FolioOptions,
  type PackageInfo,
  type ResolvedOptions,
} from "./options.ts";
import { searchFile, searchIndex } from "./search.ts";
import { alternatesOf, fileOf, type Site } from "./site.ts";
import { escapeHtml } from "./strings.ts";
import { isLatin } from "./text.ts";
import { accentOf, fontsOf, themeCss } from "./theme.ts";
import {
  absentFrom,
  canonicalOf,
  loadCurrent,
  loadVersions,
  navOf,
  pageAt,
  versionsOf,
  type Edition,
  type Editions,
} from "./versions.ts";

const entryId = "virtual:folio/entry";
const resolvedEntryId = `\0${entryId}`;
const themeId = "virtual:folio/theme.css";
const resolvedThemeId = `\0${themeId}`;
function islandsPath(root: string, islands: string): string {
  return isAbsolute(islands) ? islands : resolve(root, islands);
}

export function entryModule(root: string, options: ResolvedOptions): string {
  const islands = options.islands
    ? `import islands from ${JSON.stringify(islandsPath(root, options.islands))};`
    : "const islands = {};";
  const { theme } = options;
  const styles = [
    ...fontsOf(theme, root).map((font) => font.css),
    "@risinghq/folio/theme.css",
    themeId,
    ...(theme.css ? [resolve(root, theme.css)] : []),
  ];
  return [
    ...styles.map((file) => `import ${JSON.stringify(file)};`),
    `import { start } from "@risinghq/folio/client";`,
    islands,
    `start(islands);`,
  ].join("\n");
}

function readJson(file: string): PackageInfo {
  return JSON.parse(readFileSync(file, "utf8")) as PackageInfo;
}

/** The nearest `package.json` at or above `dir`, or none. */
export function readPackage(dir: string): PackageInfo {
  for (let current = dir; ; current = dirname(current)) {
    const file = join(current, "package.json");
    if (existsSync(file)) return readJson(file);
    if (dirname(current) === current) return {};
  }
}

/**
 * The options for a site at `root`. Its own `package.json` holds the `folio`
 * field; the package that field's `package` names, else the same one, supplies
 * the project's name, version and links.
 */
export function siteOptions(
  input: FolioOptions,
  root: string,
): ResolvedOptions {
  const site = readPackage(root);
  const target = input.package ?? site.folio?.package;
  const project = target ? readJson(join(root, target, "package.json")) : site;
  const pkg = { ...project, folio: site.folio };
  const docs = resolveOptions(input, pkg).docs;
  return resolveOptions(input, pkg, readCheckout(join(root, docs)));
}

type Route =
  | { kind: "home" }
  | { kind: "page"; slug: string }
  | { kind: "file"; path: string }
  | { kind: "missing" };

/** Matches a request path below `base` to a route; null means not a page request. */
export function matchRoute(path: string, base: string): Route | null {
  if (!path.startsWith(base)) return null;
  const rest = path.slice(base.length).replace(/\/$/, "");
  if (rest === "" || rest === "index.html") return { kind: "home" };
  if (/^docs(?:\.html|\/index\.html)?$/.test(rest))
    return { kind: "page", slug: "" };
  const page = pageRoute.exec(rest);
  if (page) return { kind: "page", slug: page[1] ?? "" };
  if (rest.startsWith("docs/") && mediaTypes[extname(rest).slice(1)])
    return { kind: "file", path: rest.slice("docs/".length) };
  if (rest.startsWith("docs/")) return { kind: "missing" };
  return null;
}

/** The files a static host tries for a path with no extension. */
const pagesAt = (path: string) => [
  `${path}.html`,
  posix.join(path, "index.html"),
];

const mediaTypes: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  svg: "image/svg+xml",
  webp: "image/webp",
  avif: "image/avif",
};

/** Preloads the Latin text and code faces, which every page paints with first. */
function fontPreloads(
  bundle: Rolldown.OutputBundle,
  base: string,
  fonts: string[],
): string[] {
  return Object.values(bundle)
    .filter(
      (file) =>
        file.type === "asset" &&
        fonts.some((name) =>
          file.fileName.includes(`/${name}-latin-wght-normal-`),
        ),
    )
    .map(
      (file) =>
        `<link rel="preload" href="${base}${file.fileName}" as="font" type="font/woff2" crossorigin>`,
    );
}

/**
 * Prerenders a page of the site when the reader hovers or presses its link,
 * so the click shows it at once. Browsers without speculation rules ignore it.
 */
function speculationRules(base: string): string {
  const rules = {
    prerender: [{ where: { href_matches: `${base}*` }, eagerness: "moderate" }],
  };
  return `<script type="speculationrules">${JSON.stringify(rules)}</script>`;
}

/** The home page and every manual page of each language, for search engines. */
function sitemap(sites: Site[]): string {
  const urls = sites
    .flatMap(({ routes, folder, pages, history }) =>
      [
        [routes.home, `${folder}index.md`] as const,
        ...pages.map((p) => [routes.page(p.slug), fileOf(p)] as const),
      ].map(([path, file]) => {
        const loc = `<loc>${escapeHtml(routes.absolute(path) ?? path)}</loc>`;
        const date = history.get(file)?.updated;
        return `<url>${loc}${date ? `<lastmod>${date}</lastmod>` : ""}</url>`;
      }),
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}

function robots({ routes }: Site): string {
  return `User-agent: *\nAllow: /\n\nSitemap: ${routes.absolute(`${routes.root}sitemap.xml`)}\n`;
}

/**
 * The social card of the home page and of each manual page. The cards' font
 * has only Latin letters, so a language in another script has no cards of its
 * own, and the site's card has no summary in it.
 */
function cards(options: ResolvedOptions, site: Site, logo: Logo | undefined) {
  const { routes } = site;
  const latin = isLatin(site.language);
  if (!latin && routes.home !== routes.root) return [];
  const host = options.url ? new URL(options.url).host : undefined;
  const mark = logo && { ...logo, src: logoUri(logo) };
  const home = {
    path: routes.card(),
    card: {
      title: options.title,
      summary: latin ? site.description : "",
      host,
      logo: mark,
    },
  };
  if (!latin) return [home];
  const pages = site.pages.map((page) => ({
    path: routes.card(page.slug),
    card: {
      site: options.title,
      title: page.title,
      summary: site.rendered.get(page.slug)?.summary ?? "",
      host,
      logo: mark,
    },
  }));
  return [home, ...pages];
}

/** The version or language whose folder holds a path, else the one with no folder. */
function inFolder<T extends { folder: string }>(
  items: [T, ...T[]],
  path: string,
): T {
  const holds = ({ folder }: T) => folder && `${path}/`.startsWith(folder);
  return items.find(holds) ?? items.find(({ folder }) => !folder) ?? items[0];
}

/** A page's address below `docs/`. */
function addressOf({ routes }: Site, slug: string): string {
  return routes.page(slug).slice(routes.site("docs/").length);
}

/** Every page under `docs/`, the home page of each language and version included. */
function addressesOf(editions: Editions): string[] {
  return editions.flatMap(({ folder: version, sites }) =>
    sites.flatMap((site) => [
      `${version}${site.folder}`.slice(0, -1),
      ...[...site.rendered.keys(), ...site.borrowed.keys()].map((slug) =>
        addressOf(site, slug),
      ),
    ]),
  );
}

/** The former addresses of each version's pages. */
function formerAddresses(editions: Editions): string[] {
  return editions.flatMap(({ sites }) =>
    sites.flatMap((site) =>
      [...site.aliases.keys()].map((slug) => addressOf(site, slug)),
    ),
  );
}

/** Where a page only other versions have would be in each version. */
function absentAddresses(editions: Editions): string[] {
  return editions.flatMap(({ sites }) =>
    sites.flatMap((site) =>
      [...absentFrom(editions, site).keys()].map((slug) =>
        addressOf(site, slug),
      ),
    ),
  );
}

/**
 * The Markdown for agents of a page, or of the home page with no slug. Only
 * the default language has it, so every other one points there.
 */
function markdownOf(main: Site, site: Site, slug?: string): string | undefined {
  if (slug === undefined)
    return main.homeSource === undefined ? undefined : main.routes.markdown();
  const own = `${main.folder}${slug.slice(site.folder.length)}`;
  return main.rendered.has(own) ? main.routes.markdown(own) : undefined;
}

function renderRoute(
  route: Route,
  editions: Editions,
  head: string,
  search: (site: Site) => string | undefined,
) {
  const path = route.kind === "page" ? route.slug : undefined;
  const edition = inFolder(editions, path ?? "");
  const { options, sites } = edition;
  const address = path?.slice(edition.folder.length);
  const site = address === undefined ? sites[0] : inFolder(sites, address);
  const isHome =
    route.kind === "home" || `${address}/` === (site.folder || "/");
  // A folder's address opens its index.md.
  const slugs =
    isHome || address === undefined ? [] : [address, `${address}/index`];
  const slug = slugs.find((s) => site.rendered.has(s) || site.borrowed.has(s));
  const moved =
    slug === undefined ? site.aliases.get(slugs[0] ?? "") : undefined;
  if (moved !== undefined) {
    const url = site.routes.page(moved);
    const title = pageAt(site, moved)?.title ?? moved;
    const canonical = site.routes.absolute(url) ?? url;
    return { status: 200, html: redirectPage(url, title, canonical) };
  }
  const borrowed = site.borrowed.get(slug ?? "");
  const page = site.rendered.get(slug ?? "") ?? borrowed?.page;
  const elsewhere =
    slug === undefined && slugs.length > 0
      ? absentFrom(editions, site)
      : new Map<string, string>();
  const absent = slugs.find((s) => elsewhere.has(s));
  const known = slug ?? absent;
  const shared = {
    options,
    nav: navOf(editions, site, options, known),
    routes: site.routes,
    sections: site.sections,
    language: site.language,
    alternates: alternatesOf(sites, site, known),
    borrowed: site.borrowed,
    versions: versionsOf(editions, edition, site, known),
    assets: { head, search: search(site) },
  };
  const found = {
    ...shared,
    canonical: canonicalOf(editions, edition, site, known),
    markdown: markdownOf(sites[0], site, known),
  };
  if (isHome) {
    const { home, description } = site;
    return { status: 200, html: homePage({ ...found, home, description }) };
  }
  if (slug !== undefined && page) {
    const entry = borrowed ?? site.pages.find((each) => each.slug === slug);
    const file = fileOf({ slug: borrowed?.origin ?? slug, file: entry?.file });
    const history = site.history.get(file);
    const html = manualPage({
      ...found,
      slug,
      page,
      file,
      alone: entry?.alone,
      credits: creditsOf(page.authors, history?.people ?? [], options),
      updated: options.updated ? history?.updated : undefined,
    });
    return { status: 200, html };
  }
  if (absent !== undefined) {
    const title = elsewhere.get(absent) ?? "";
    const html = absentPage({ ...shared, slug: absent, title });
    return { status: 200, html };
  }
  return { status: 404, html: notFoundPage(shared) };
}

interface Response {
  status: number;
  type: string;
  body: string | Buffer;
}

const markdownType = "text/markdown; charset=utf-8";

/** Whether a path under `base` can name one of the files for agents. */
function agentPath(path: string, base: string): boolean {
  return path.startsWith(base) && /\.md$|\/llms(?:-full)?\.txt$/.test(path);
}

/** The home page and every manual page, by source file. */
function pagesByFile(site: Site, docs: string): [string, RenderedPage][] {
  const pages = site.pages.flatMap((entry): [string, RenderedPage][] => {
    const page = site.rendered.get(entry.slug);
    return page ? [[join(docs, fileOf(entry)), page]] : [];
  });
  return site.home
    ? [...pages, [join(docs, site.folder, "index.md"), site.home]]
    : pages;
}

export function folio(input: FolioOptions = {}): Plugin {
  let options: ResolvedOptions;
  let config: ResolvedConfig;

  /**
   * The names the islands module exports, read from the built module. None
   * without an islands option; undefined when they are only known at run time.
   */
  async function islandNames(
    context: Rolldown.PluginContext,
  ): Promise<Set<string> | undefined> {
    if (!options.islands) return new Set();
    const resolved = await context.resolve(
      islandsPath(config.root, options.islands),
      resolvedEntryId,
    );
    const code = resolved && context.getModuleInfo(resolved.id)?.code;
    if (!code) return undefined;
    return exportedIslands(
      context.parse(code) as unknown as Parameters<typeof exportedIslands>[0],
    );
  }

  const logo = async () =>
    options.logo ? readLogo(join(config.root, options.logo)) : undefined;

  /** Whether the project's public folder has a file, which then replaces folio's. */
  const own = (file: string) =>
    Boolean(config.publicDir && existsSync(join(config.publicDir, file)));

  /** The address of the public HTML file that a static host serves at `url`. */
  function publicPage(url: string): string | undefined {
    const path = url.split(/[?#]/)[0] ?? "";
    if (!path.startsWith(config.base) || extname(path)) return undefined;
    const rest = decodeURIComponent(path.slice(config.base.length));
    const file = pagesAt(rest.replace(/\/$/, "")).find(own);
    return file && `${config.base}${encodeURI(file)}`;
  }

  // A git ref's manual does not change, so a server reads the older versions once.
  let versions: Promise<Edition[]> | undefined;

  async function loadEditions(): Promise<Editions> {
    const { root, base, cacheDir } = config;
    versions ??= loadVersions(root, options, base, join(cacheDir, "folio"));
    const [current, older] = await Promise.all([
      loadCurrent(root, options, base),
      versions,
    ]);
    return [current, ...older];
  }

  /** The pages' files outside the docs folder, which the server watches too. */
  const outerFiles = new Set<string>();

  async function serve(
    server: ViteDevServer,
    url: string,
    accept: string | undefined,
  ): Promise<Response | null> {
    const path = decodeURIComponent(url.split(/[?#]/)[0] ?? "");
    const icons = iconFiles(await logo(), accentOf(options.theme));
    const icon = icons.find(
      ({ file }) => path === `${config.base}${file}` && !own(file),
    );
    if (icon) return { status: 200, type: icon.type, body: icon.body };
    const negotiated = prefersMarkdown(accept)
      ? markdownPath(path, config.base)
      : undefined;
    const wanted = negotiated ?? (agentPath(path, config.base) ? path : null);
    const route = matchRoute(path, config.base);
    const search =
      path.startsWith(config.base) && path.endsWith("/search.json");
    if (!route && !wanted && !search) return null;
    const editions = await loadEditions();
    for (const { file } of editions[0].sites.flatMap(({ pages }) => pages)) {
      const outer = file && join(config.root, options.docs, file);
      if (!outer || outerFiles.has(outer)) continue;
      outerFiles.add(outer);
      server.watcher.add(outer);
    }
    const searched = editions
      .flatMap(({ sites }) => sites)
      .find(({ routes }) => routes.search === path);
    if (searched) {
      const type = "application/json; charset=utf-8";
      return { status: 200, type, body: searchIndex(searched) };
    }
    if (wanted) {
      const file = editions
        .flatMap((edition) => agentFiles(edition.sites[0], edition.options))
        .find(
          (agent) =>
            `${config.base}${agent.path}` === wanted && !own(agent.path),
        );
      if (file) {
        const type = file.path.endsWith(".md")
          ? markdownType
          : "text/plain; charset=utf-8";
        return { status: 200, type, body: file.body };
      }
    }
    if (!route) return null;
    if (route.kind === "file") {
      const { folder, dir, sites } = inFolder(editions, route.path);
      const file = route.path.slice(folder.length);
      if (!sites.some(({ files }) => files.includes(file))) return null;
      return {
        status: 200,
        type: mediaTypes[extname(file).slice(1)] ?? "",
        body: await readFile(join(dir, file)),
      };
    }
    // transformIndexHtml adds the base to these paths.
    const head = [
      iconLinks("/", icons),
      `<script type="module" src="/@id/${entryId}"></script>`,
    ].join("\n");
    const { status, html } = renderRoute(
      route,
      editions,
      head,
      (site) => site.routes.search,
    );
    return {
      status,
      type: "text/html; charset=utf-8",
      body: await server.transformIndexHtml(url, html),
    };
  }

  return {
    name: "folio",
    config() {
      return {
        // MPA lets `vite preview` serve the emitted pages the way GitHub
        // Pages does: `docs/x/index.html`, `docs/x.html`, else a 404.
        appType: "mpa",
        build: { rolldownOptions: { input: { folio: entryId } } },
      };
    },
    configResolved(resolved) {
      config = resolved;
      options = siteOptions(input, resolved.root);
    },
    resolveId(id) {
      return id === entryId || id === themeId ? `\0${id}` : null;
    },
    load(id) {
      if (id === resolvedEntryId) return entryModule(config.root, options);
      if (id === resolvedThemeId) return themeCss(options.theme, config.root);
      return null;
    },
    configureServer(server) {
      const docs = join(config.root, options.docs);
      server.watcher.add(docs);
      server.watcher.on("all", (_, file) => {
        if (file.startsWith(docs) || outerFiles.has(file))
          server.ws.send({ type: "full-reload" });
      });
      server.middlewares.use(async (req, res, next) => {
        if (req.method !== "GET" || !req.url) return next();
        let response: Response | null;
        try {
          response = await serve(server, req.url, req.headers.accept);
        } catch (error) {
          return next(error);
        }
        if (!response) {
          req.url = publicPage(req.url) ?? req.url;
          return next();
        }
        res.statusCode = response.status;
        res.setHeader("Content-Type", response.type);
        res.setHeader("Vary", "Accept");
        res.end(response.body);
      });
    },
    async generateBundle(_, bundle) {
      const entry = Object.values(bundle).find(
        (chunk) =>
          chunk.type === "chunk" &&
          chunk.isEntry &&
          chunk.facadeModuleId === resolvedEntryId,
      );
      if (!entry || entry.type !== "chunk")
        throw new Error("folio: the client entry was not built");
      const css = [...(entry.viteMetadata?.importedCss ?? [])];
      const mark = await logo();
      const accent = accentOf(options.theme);
      const icons = iconFiles(mark, accent);
      const fonts = fontsOf(options.theme, config.root).map(({ name }) => name);
      const head = [
        iconLinks(config.base, icons),
        ...fontPreloads(bundle, config.base, fonts),
        ...css.map(
          (file) => `<link rel="stylesheet" href="${config.base}${file}">`,
        ),
        `<script type="module" src="${config.base}${entry.fileName}"></script>`,
        speculationRules(config.base),
      ].join("\n");
      const editions = await loadEditions();
      // A tag cannot be fixed, so only the current manual's links and islands are checked.
      const [{ sites }] = editions;
      const sourcePages = sites.flatMap((site) =>
        pagesByFile(site, options.docs),
      );
      const exported = await islandNames(this);
      const missing = exported
        ? missingIslands(
            new Map(sourcePages.map(([file, page]) => [file, page.islands])),
            exported,
          )
        : [];
      if (missing.length > 0) {
        const lacks = options.islands
          ? `${options.islands} does not export`
          : "no islands option is set for";
        this.error(
          missing
            .map(({ page, names }) => `${page}: ${lacks} ${names.join(", ")}`)
            .join("\n"),
        );
      }
      const emitted = new Set(Object.keys(bundle));
      const emit = (fileName: string, source: string | Uint8Array) => {
        emitted.add(fileName);
        this.emitFile({ type: "asset", fileName, source });
      };
      for (const icon of icons) if (!own(icon.file)) emit(icon.file, icon.body);
      if (options.url) {
        if (!own("sitemap.xml")) emit("sitemap.xml", sitemap(sites));
        // Crawlers read robots.txt only at the host's root.
        if (config.base === "/" && !own("robots.txt"))
          emit("robots.txt", robots(sites[0]));
        if (options.ogImage === undefined) {
          const drawn = sites.flatMap((site) => cards(options, site, mark));
          const images = await renderCards(
            drawn.map(({ card }) => card),
            accent.dark,
          );
          drawn.forEach(({ path }, i) =>
            emit(path.slice(config.base.length), images[i]!),
          );
        }
      }
      const files = editions.flatMap((edition) =>
        [...new Set(edition.sites.flatMap((site) => site.files))].map(
          (file) => ({
            path: `docs/${edition.folder}${file}`,
            source: join(edition.dir, file),
          }),
        ),
      );
      const sources = await Promise.all(
        files.map(({ source }) => readFile(source)),
      );
      files.forEach(({ path }, i) => emit(path, sources[i]!));
      if (config.base.startsWith("/") && !own("_headers")) {
        emit("_headers", cacheHeaders(config.base, config.build.assetsDir));
      }
      // GitHub Pages runs Jekyll on a branch without it, which renders the .md files.
      if (!own(".nojekyll")) emit(".nojekyll", "");
      const search = new Map<Site, string>();
      for (const edition of editions) {
        for (const file of agentFiles(edition.sites[0], edition.options)) {
          if (!own(file.path)) emit(file.path, file.body);
        }
        for (const site of edition.sites) {
          const index = searchIndex(site);
          const indexFile = searchFile(config.build.assetsDir, index);
          emit(indexFile, index);
          search.set(site, `${config.base}${indexFile}`);
        }
      }
      const render = (route: Route) =>
        renderRoute(route, editions, head, (site) => search.get(site)).html;
      emit("index.html", render({ kind: "home" }));
      emit("404.html", render({ kind: "missing" }));
      const emitPage = (slug: string) => {
        const html = render({ kind: "page", slug });
        const path = slug ? `docs/${slug}` : "docs";
        for (const file of [`${path}/index.html`, `${path}.html`])
          if (!emitted.has(file) && !own(file)) emit(file, html);
      };
      addressesOf(editions).forEach(emitPage);
      const serves = (path: string) =>
        [path, ...pagesAt(path)].some((file) => emitted.has(file) || own(file));
      const dead = sourcePages.flatMap(([file, page]) =>
        page.siteLinks
          .filter(({ path }) => !serves(unescape(path)))
          .map(({ href }) => `${file}: nothing to serve at ${href}`),
      );
      if (dead.length > 0) this.error(dead.join("\n"));
      // Last, so a link of the manual to a page it lacks or an old address is still an error.
      formerAddresses(editions).forEach(emitPage);
      absentAddresses(editions).forEach(emitPage);
    },
    writeBundle({ dir }, bundle) {
      const { base, build } = config;
      if (!process.env.VERCEL || !dir || !base.startsWith("/")) return;
      const routes = vercelRoutes(base, build.assetsDir, Object.keys(bundle));
      writeVercelOutput(process.cwd(), dir, base, routes);
    },
  };
}
