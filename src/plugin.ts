import { existsSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, extname, isAbsolute, join, posix, resolve } from "node:path";
import { unescape } from "node:querystring";

import type { Plugin, ResolvedConfig, Rolldown, ViteDevServer } from "vite";

import { agentFiles } from "./agents.ts";
import { readCheckout } from "./checkout.ts";
import { cacheHeaders, vercelRoutes, writeVercelOutput } from "./hosts.ts";
import { iconFiles, iconLinks, logoUri, readLogo, type Logo } from "./icons.ts";
import { exportedIslands, missingIslands } from "./island-names.ts";
import { homePage, manualPage, notFoundPage } from "./layout.ts";
import { docsFile } from "./links.ts";
import { escapeHtml, type RenderedPage } from "./markdown.ts";
import { markdownPath, pageRoute, prefersMarkdown } from "./negotiate.ts";
import { renderCard } from "./og.ts";
import {
  resolveOptions,
  type FolioOptions,
  type PackageInfo,
  type ResolvedOptions,
} from "./options.ts";
import { searchFile, searchIndex } from "./search.ts";
import { alternatesOf, loadSites, untranslatedIn, type Site } from "./site.ts";
import { isLatin } from "./text.ts";
import { accentOf, fontsOf, themeCss } from "./theme.ts";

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
  const page = pageRoute.exec(rest);
  if (page) return { kind: "page", slug: page[1] ?? "" };
  const file = docsFile.exec(rest.slice("docs/".length));
  if (rest.startsWith("docs/") && file)
    return { kind: "file", path: file[1] ?? "" };
  if (rest.startsWith("docs/") || rest === "docs") return { kind: "missing" };
  return null;
}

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
    .flatMap(({ routes, folder, pages, updated }) =>
      [
        [routes.home, `${folder}index.md`] as const,
        ...pages.map((p) => [routes.page(p.slug), `${p.slug}.md`] as const),
      ].map(([path, file]) => {
        const loc = `<loc>${escapeHtml(routes.absolute(path) ?? path)}</loc>`;
        const date = updated.get(file);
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
  if (!latin && site.folder) return [];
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

type Sites = [Site, ...Site[]];

/** The language a page of the docs folder is in. */
function siteOf(sites: Sites, slug: string): Site {
  return (
    sites.find(({ folder }) => folder && `${slug}/`.startsWith(folder)) ??
    sites[0]
  );
}

/** Every page under `docs/` in one language, its home page included. */
function slugsOf({ folder, pages }: Site): string[] {
  const slugs = pages.map((page) => page.slug);
  return folder ? [folder.slice(0, -1), ...slugs] : slugs;
}

function renderRoute(
  route: Route,
  sites: Sites,
  options: ResolvedOptions,
  head: string,
  search: (site: Site) => string | undefined,
) {
  const slug = route.kind === "page" ? route.slug : undefined;
  const site = siteOf(sites, slug ?? "");
  const page = slug === undefined ? undefined : site.rendered.get(slug);
  const shared = {
    options,
    routes: site.routes,
    pages: site.pages,
    language: site.language,
    alternates: alternatesOf(sites, site, page && slug),
    untranslated: untranslatedIn(sites, site),
    assets: { head, search: search(site) },
  };
  if (route.kind === "home" || `${slug}/` === site.folder) {
    const { home, description } = site;
    return { status: 200, html: homePage({ ...shared, home, description }) };
  }
  if (slug !== undefined && page) {
    const updated = site.updated.get(`${slug}.md`);
    return {
      status: 200,
      html: manualPage({ ...shared, slug, page, updated }),
    };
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
  const pages = [...site.rendered].map(
    ([slug, page]): [string, RenderedPage] => [join(docs, `${slug}.md`), page],
  );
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
    const sites = await loadSites(config.root, options, config.base);
    const searched = sites.find(({ routes }) => routes.search === path);
    if (searched) {
      const type = "application/json; charset=utf-8";
      return { status: 200, type, body: searchIndex(searched) };
    }
    if (wanted) {
      const file = sites
        .flatMap((site) => agentFiles(site, options))
        .find((agent) => `${config.base}${agent.path}` === wanted);
      if (file) {
        const type = file.path.endsWith(".md")
          ? markdownType
          : "text/plain; charset=utf-8";
        return { status: 200, type, body: file.body };
      }
    }
    if (!route) return null;
    if (route.kind === "file") {
      if (!sites.some(({ files }) => files.includes(route.path))) return null;
      return {
        status: 200,
        type: mediaTypes[extname(route.path).slice(1)] ?? "",
        body: await readFile(join(config.root, options.docs, route.path)),
      };
    }
    // transformIndexHtml adds the base to these paths.
    const head = [
      iconLinks("/", icons),
      `<script type="module" src="/@id/${entryId}"></script>`,
    ].join("\n");
    const { status, html } = renderRoute(
      route,
      sites,
      options,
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
      server.watcher.on("change", (file) => {
        if (file.startsWith(docs)) server.ws.send({ type: "full-reload" });
      });
      server.middlewares.use(async (req, res, next) => {
        if (req.method !== "GET" || !req.url) return next();
        let response: Response | null;
        try {
          response = await serve(server, req.url, req.headers.accept);
        } catch (error) {
          return next(error);
        }
        if (!response) return next();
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
      const sites = await loadSites(config.root, options, config.base);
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
          const images = await Promise.all(
            drawn.map(({ card }) => renderCard(card, accent.dark)),
          );
          drawn.forEach(({ path }, i) =>
            emit(path.slice(config.base.length), images[i]!),
          );
        }
      }
      const files = [...new Set(sites.flatMap((site) => site.files))];
      const sources = await Promise.all(
        files.map((file) => readFile(join(config.root, options.docs, file))),
      );
      files.forEach((file, i) => emit(`docs/${file}`, sources[i]!));
      if (config.base.startsWith("/") && !own("_headers")) {
        emit("_headers", cacheHeaders(config.base, config.build.assetsDir));
      }
      // GitHub Pages runs Jekyll on a branch without it, which renders the .md files.
      if (!own(".nojekyll")) emit(".nojekyll", "");
      const search = new Map<Site, string>();
      for (const site of sites) {
        for (const file of agentFiles(site, options)) {
          if (!own(file.path)) emit(file.path, file.body);
        }
        const index = searchIndex(site);
        const indexFile = searchFile(config.build.assetsDir, index);
        emit(indexFile, index);
        search.set(site, `${config.base}${indexFile}`);
      }
      const render = (route: Route) =>
        renderRoute(route, sites, options, head, (site) => search.get(site))
          .html;
      emit("index.html", render({ kind: "home" }));
      emit("404.html", render({ kind: "missing" }));
      for (const slug of sites.flatMap(slugsOf)) {
        const html = render({ kind: "page", slug });
        emit(`docs/${slug}/index.html`, html);
        emit(`docs/${slug}.html`, html);
      }
      const serves = (path: string) =>
        [path, `${path}.html`, posix.join(path, "index.html")].some(
          (file) => emitted.has(file) || own(file),
        );
      const dead = sourcePages.flatMap(([file, page]) =>
        page.siteLinks
          .filter(({ path }) => !serves(unescape(path)))
          .map(({ href }) => `${file}: nothing to serve at ${href}`),
      );
      if (dead.length > 0) this.error(dead.join("\n"));
    },
    async writeBundle({ dir }) {
      if (!process.env.VERCEL || !dir || !config.base.startsWith("/")) return;
      const sites = await loadSites(config.root, options, config.base);
      writeVercelOutput(
        process.cwd(),
        dir,
        config.base,
        vercelRoutes(
          config.base,
          config.build.assetsDir,
          sites.flatMap(slugsOf),
        ),
      );
    },
  };
}
