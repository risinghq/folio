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
import {
  homePage,
  manualPage,
  notFoundPage,
  routesFor,
  type Assets,
  type Routes,
} from "./layout.ts";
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
import { loadSite, type Site } from "./site.ts";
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

/** The dev server builds the search index on each request, so it has no hash. */
const devSearchPath = (base: string) => `${base}search.json`;

/** The home page and every manual page, for search engines. */
function sitemap(routes: Routes, site: Site): string {
  const urls = [
    [routes.home, "index.md"],
    ...site.pages.map((p) => [routes.page(p.slug), `${p.slug}.md`]),
  ]
    .map(([path, file]) => {
      const loc = `<loc>${escapeHtml(routes.absolute(path!) ?? path!)}</loc>`;
      const date = site.updated.get(file!);
      return `<url>${loc}${date ? `<lastmod>${date}</lastmod>` : ""}</url>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}

function robots(routes: Routes): string {
  return `User-agent: *\nAllow: /\n\nSitemap: ${routes.absolute(`${routes.home}sitemap.xml`)}\n`;
}

/** The social card of the home page and of each manual page. */
function cards(
  options: ResolvedOptions,
  routes: Routes,
  site: Site,
  logo: Logo | undefined,
) {
  const host = options.url ? new URL(options.url).host : undefined;
  const mark = logo && { ...logo, src: logoUri(logo) };
  const home = {
    path: routes.card(),
    card: {
      title: options.title,
      summary: options.description || site.home?.summary || "",
      host,
      logo: mark,
    },
  };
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

function renderRoute(
  route: Route,
  site: Site,
  options: ResolvedOptions,
  base: string,
  assets: Assets,
) {
  const routes = routesFor(base, options.url);
  const shared = { options, routes, pages: site.pages, assets };
  if (route.kind === "home")
    return { status: 200, html: homePage({ ...shared, home: site.home }) };
  const page =
    route.kind === "page" ? site.rendered.get(route.slug) : undefined;
  if (route.kind === "page" && page) {
    return {
      status: 200,
      html: manualPage({
        ...shared,
        slug: route.slug,
        page,
        updated: site.updated.get(`${route.slug}.md`),
      }),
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
  const rest = path.slice(base.length);
  return (
    path.startsWith(base) &&
    (rest.endsWith(".md") || rest === "llms.txt" || rest === "llms-full.txt")
  );
}

/** The home page and every manual page, by source file. */
function pagesByFile(site: Site, docs: string): [string, RenderedPage][] {
  const pages = [...site.rendered].map(
    ([slug, page]): [string, RenderedPage] => [join(docs, `${slug}.md`), page],
  );
  return site.home ? [...pages, [join(docs, "index.md"), site.home]] : pages;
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
    const search = path === devSearchPath(config.base);
    if (!route && !wanted && !search) return null;
    const routes = routesFor(config.base, options.url);
    const site = await loadSite(config.root, options, routes);
    if (search) {
      const type = "application/json; charset=utf-8";
      return { status: 200, type, body: searchIndex(site, routes) };
    }
    if (wanted) {
      const file = agentFiles(site, options, routes).find(
        (agent) => `${routes.home}${agent.path}` === wanted,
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
      if (!site.files.includes(route.path)) return null;
      return {
        status: 200,
        type: mediaTypes[extname(route.path).slice(1)] ?? "",
        body: await readFile(join(config.root, options.docs, route.path)),
      };
    }
    // transformIndexHtml adds the base to these paths.
    const assets = {
      head: [
        iconLinks("/", icons),
        `<script type="module" src="/@id/${entryId}"></script>`,
      ].join("\n"),
      search: devSearchPath(config.base),
    };
    const { status, html } = renderRoute(
      route,
      site,
      options,
      config.base,
      assets,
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
      const routes = routesFor(config.base, options.url);
      const site = await loadSite(config.root, options, routes);
      const sourcePages = pagesByFile(site, options.docs);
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
        if (!own("sitemap.xml")) emit("sitemap.xml", sitemap(routes, site));
        // Crawlers read robots.txt only at the host's root.
        if (config.base === "/" && !own("robots.txt"))
          emit("robots.txt", robots(routes));
        if (options.ogImage === undefined) {
          const drawn = cards(options, routes, site, mark);
          const images = await Promise.all(
            drawn.map(({ card }) => renderCard(card, accent.dark)),
          );
          drawn.forEach(({ path }, i) =>
            emit(path.slice(routes.home.length), images[i]!),
          );
        }
      }
      const sources = await Promise.all(
        site.files.map((file) =>
          readFile(join(config.root, options.docs, file)),
        ),
      );
      site.files.forEach((file, i) => emit(`docs/${file}`, sources[i]!));
      if (config.base.startsWith("/") && !own("_headers")) {
        emit("_headers", cacheHeaders(config.base, config.build.assetsDir));
      }
      // GitHub Pages runs Jekyll on a branch without it, which renders the .md files.
      if (!own(".nojekyll")) emit(".nojekyll", "");
      for (const file of agentFiles(site, options, routes)) {
        if (!own(file.path)) emit(file.path, file.body);
      }
      const index = searchIndex(site, routes);
      const indexFile = searchFile(config.build.assetsDir, index);
      emit(indexFile, index);
      const assets = { head, search: `${config.base}${indexFile}` };
      emit(
        "index.html",
        renderRoute({ kind: "home" }, site, options, config.base, assets).html,
      );
      emit(
        "404.html",
        renderRoute({ kind: "missing" }, site, options, config.base, assets)
          .html,
      );
      for (const page of site.pages) {
        const { html } = renderRoute(
          { kind: "page", slug: page.slug },
          site,
          options,
          config.base,
          assets,
        );
        emit(`docs/${page.slug}/index.html`, html);
        emit(`docs/${page.slug}.html`, html);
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
      const routes = routesFor(config.base, options.url);
      const { pages } = await loadSite(config.root, options, routes);
      writeVercelOutput(
        process.cwd(),
        dir,
        config.base,
        vercelRoutes(
          config.base,
          config.build.assetsDir,
          pages.map((page) => page.slug),
        ),
      );
    },
  };
}
