import { glyph } from "./glyphs.ts";
import { groupPages, type PageEntry } from "./manual.ts";
import {
  escapeHtml,
  islandElement,
  replaceIslands,
  trailingIsland,
  type RenderedPage,
} from "./markdown.ts";
import {
  repositoryFileUrl,
  type ResolvedOptions,
  type Words,
} from "./options.ts";
import type { Routes } from "./routes.ts";
import type { Borrowed } from "./site.ts";
import { english, isLatin, type Language, type Text } from "./text.ts";

/** What a built page links to: Vite's script and style tags for the client entry. */
export interface Assets {
  head: string;
  /** The search index's address. None leaves the header without search. */
  search?: string;
}

/** The page in one of the manual's languages. */
export interface Alternate {
  language: Language;
  url: string;
  /** False when `url` shows the page in another language. */
  translated: boolean;
}

/** The page in one version of the manual. */
export interface VersionLink {
  /** None when the current manual has no version number. */
  name?: string;
  url: string;
  /** The version's home page. */
  home: string;
  /** Whether this is the version the reader is in. */
  current: boolean;
  /** False when the version lacks the page, and `url` says so. */
  has: boolean;
}

export interface PageInput {
  options: ResolvedOptions;
  routes: Routes;
  pages: PageEntry[];
  assets: Assets;
  /** English when unset. */
  language?: Language;
  /** The page in every language, the default language first. */
  alternates?: Alternate[];
  /** The untranslated pages, by slug. */
  borrowed?: Map<string, Borrowed>;
  /** The page in every version, the latest first. */
  versions?: VersionLink[];
  /** The address search engines show for the page, when it is another one. */
  canonical?: string;
  /** The page's Markdown for agents, when it has one. */
  markdown?: string;
}

/** The latest version, when the page belongs to an older one. */
function newerThan({ versions: [latest] = [] }: PageInput) {
  return latest?.current ? undefined : latest;
}

/** The image a page shares, as a full URL, or none. */
function shareImage(input: PageInput, slug?: string): string | undefined {
  const { options, routes, language = english } = input;
  const image = options.ogImage;
  if (image === false) return undefined;
  if (image === undefined) {
    // Only the latest manual has cards, and their font has only Latin letters.
    // Every other page shares the site's card.
    const card =
      isLatin(language) && !newerThan(input)
        ? routes.card(slug)
        : `${routes.root}og/index.png`;
    return routes.absolute(card);
  }
  if (/^https?:\/\//.test(image)) return image;
  return routes.absolute(`${routes.root}${image.replace(/^\//, "")}`);
}

/** How a page presents itself to search engines and link previews. */
interface Social {
  title: string;
  url?: string;
  image?: string;
}

interface Shell {
  title: string;
  description: string;
  body: string;
  /** None marks a page search engines should not index. */
  social?: Social;
}

/** The page's translations, for search engines, which read only full URLs. */
function alternateLinks(input: PageInput): string[] {
  const { routes, alternates = [], language = english } = input;
  const translated = alternates.filter((page) => page.translated);
  const own = translated.some((page) => page.language.code === language.code);
  if (!own || translated.length < 2 || newerThan(input)) return [];
  const link = (code: string, { url }: Alternate) => {
    const href = routes.absolute(url);
    return href
      ? `<link rel="alternate" hreflang="${code}" href="${escapeHtml(href)}">`
      : "";
  };
  const links = translated.map((page) => link(page.language.code, page));
  const fallback = alternates[0];
  return fallback?.translated ? [...links, link("x-default", fallback)] : links;
}

function socialTags(shell: Shell, input: PageInput): string {
  const social = shell.social;
  if (!social) return `<meta name="robots" content="noindex">`;
  const property = (name: string, content: string | undefined) =>
    content ? `<meta property="${name}" content="${escapeHtml(content)}">` : "";
  const canonical = input.canonical
    ? input.routes.absolute(input.canonical)
    : social.url;
  return [
    canonical ? `<link rel="canonical" href="${escapeHtml(canonical)}">` : "",
    ...alternateLinks(input),
    property("og:type", "website"),
    property("og:site_name", input.options.title),
    property("og:title", social.title),
    property("og:description", shell.description),
    property("og:url", social.url),
    property("og:image", social.image),
    social.image
      ? `<meta name="twitter:card" content="summary_large_image">`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Runs before first paint, so the saved theme never flashes. It is inline
 * because a module script runs after the page has painted.
 */
const themeScript = `<script>try{var t=localStorage.getItem("folio-theme");document.documentElement.dataset.theme=t==="light"||t==="dark"?t:matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}catch(e){document.documentElement.dataset.theme="light"}</script>`;

function document(shell: Shell, input: PageInput): string {
  const { code, dir, text } = input.language ?? english;
  return `<!doctype html>
<html lang="${code}"${dir === "rtl" ? ' dir="rtl"' : ""}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(shell.title)}</title>
${shell.description ? `<meta name="description" content="${escapeHtml(shell.description)}">` : ""}
${socialTags(shell, input)}
${input.markdown ? `<link rel="alternate" type="text/markdown" href="${escapeHtml(input.markdown)}">` : ""}
${themeScript}
${input.assets.head}
</head>
<body data-copied="${escapeHtml(text.copied)}">
${shell.body}
</body>
</html>
`;
}

const pageNumber = (index: number) => String(index + 1).padStart(2, "0");

function searchButton(assets: Assets, text: Text): string {
  if (!assets.search) return "";
  const words = `data-results="${escapeHtml(text.results)}" data-no-results="${escapeHtml(text.noResults)}"`;
  return `<button class="search-button" type="button" data-search="${escapeHtml(assets.search)}" ${words} aria-keyshortcuts="/ Control+K" aria-label="${escapeHtml(text.searchManual)}">${glyph("search")}<span class="search-label">${escapeHtml(text.search)}</span><kbd aria-hidden="true">/</kbd></button>`;
}

/** The page in the other languages: a popover of links, so it needs no script. */
function languageMenu(input: PageInput, text: Text): string {
  const { alternates = [], language = english } = input;
  if (alternates.length < 2) return "";
  const links = alternates
    .map(({ language: { code, name }, url }) => {
      const current = code === language.code ? ' aria-current="true"' : "";
      return `<a href="${url}" lang="${code}" hreflang="${code}"${current}>${escapeHtml(name)}</a>`;
    })
    .join("");
  return `<button class="language-toggle" type="button" popovertarget="languages" aria-label="${escapeHtml(text.language)}">${glyph("language")}</button><div class="menu language-menu" id="languages" popover>${links}</div>`;
}

/** The version beside the brand. With older ones to read, it opens a menu of them. */
function versionMenu(input: PageInput, text: Text): string {
  const { options, versions = [] } = input;
  const own = escapeHtml(options.version ?? text.latest);
  if (versions.length < 2)
    return options.version ? `<span class="version">${own}</span>` : "";
  const links = versions
    .map(({ name, url, current, has }) => {
      const attribute = current ? ' aria-current="true"' : "";
      const without = has
        ? ""
        : `<small>${escapeHtml(text.withoutPage)}</small>`;
      return `<a href="${url}"${attribute}>${escapeHtml(name ?? text.latest)}${without}</a>`;
    })
    .join("");
  const label = text.version.replace("{name}", () => own);
  return `<button class="version" type="button" popovertarget="versions" aria-label="${label}">${own}${glyph("chevronDown")}</button><div class="menu version-menu" id="versions" popover>${links}</div>`;
}

/**
 * What the reader should know before the page: that it is not in their
 * language, and where the latest version is when this one is older.
 */
function notice(input: PageInput, untranslated = false): string {
  const { text } = input.language ?? english;
  const latest = newerThan(input);
  const parts = untranslated ? [escapeHtml(text.untranslated)] : [];
  if (latest) {
    const name = input.options.version ?? "";
    const url = latest.has ? latest.url : latest.home;
    parts.push(
      escapeHtml(text.oldVersion.replace("{name}", () => name)),
      `<a href="${url}">${escapeHtml(text.readLatest)}</a>`,
    );
  }
  return parts.length ? `<p class="notice">${parts.join(" ")}</p>` : "";
}

/**
 * A page's HTML without its islands when it belongs to an older version: the
 * site's islands are the latest version's code. Each becomes a link to the
 * latest page, when there is one.
 */
function withoutOldIslands(html: string, input: PageInput, text: Text): string {
  const latest = newerThan(input);
  if (!latest) return html;
  const link = latest.has
    ? `<p><a href="${latest.url}">${escapeHtml(text.liveDemo)}</a></p>`
    : "";
  return replaceIslands(html, link);
}

function header(input: PageInput, inManual: boolean): string {
  const { options, routes, pages, assets } = input;
  const { text } = input.language ?? english;
  const manual = `<a href="${routes.page(pages[0]?.slug ?? "")}"${inManual ? ' aria-current="true"' : ""}>${escapeHtml(text.manual)}</a>`;
  const links = [
    ...options.nav.map(({ text: words, href }) => ({
      text: inLanguage(words, input),
      href,
    })),
    ...(options.npm
      ? [{ text: "npm", href: `https://www.npmjs.com/package/${options.npm}` }]
      : []),
    ...(options.repository
      ? [{ text: "GitHub", href: options.repository }]
      : []),
  ]
    .map((link) => {
      const external = /^https?:/.test(link.href) ? ' rel="noreferrer"' : "";
      return `<a href="${escapeHtml(link.href)}"${external}>${escapeHtml(link.text)}</a>`;
    })
    .join("");
  // The logo is the tab icon's file, so the browser fetches it once.
  const mark = options.logo
    ? `<img class="brand-logo" src="${routes.root}favicon.svg" alt="" height="22">`
    : `<span class="brand-mark" aria-hidden="true"></span>`;
  return `<a class="skip" href="#content">${escapeHtml(text.skip)}</a>
<header class="site-header">
<a class="brand" href="${routes.home}">${mark}${escapeHtml(options.title)}</a>${versionMenu(input, text)}
<nav class="site-nav" aria-label="${escapeHtml(text.site)}">${manual}${links}</nav>
${searchButton(assets, text)}${languageMenu(input, text)}<button class="theme-toggle" type="button" aria-label="${escapeHtml(text.theme)}"></button>
</header>`;
}

/** The untranslated pages, under the name of the language each is written in. */
function untranslatedList(input: PageInput, current: string): string {
  const { routes, borrowed = new Map<string, Borrowed>() } = input;
  const groups = Map.groupBy(borrowed.values(), (page) => page.language);
  return [...groups]
    .map(([language, pages]) => {
      const items = pages
        .map(({ slug, title }) => {
          const currentAttr = slug === current ? ' aria-current="page"' : "";
          return `<li><a href="${routes.page(slug)}"${currentAttr}><span class="num"></span><span>${escapeHtml(title)}</span></a></li>`;
        })
        .join("");
      return `<div ${written(language)}><p class="sidebar-group">${escapeHtml(language.name)}</p><ul>${items}</ul></div>`;
    })
    .join("");
}

/** The attributes of text in another language than the page around it. */
function written({ code, dir }: Language): string {
  return `lang="${code}" dir="${dir}"`;
}

function sidebar(input: PageInput, current: string): string {
  const { pages, routes } = input;
  const { text } = input.language ?? english;
  const item = (page: PageEntry) => {
    const index = pages.indexOf(page);
    const currentAttr = page.slug === current ? ' aria-current="page"' : "";
    return `<li><a href="${routes.page(page.slug)}"${currentAttr}><span class="num">${pageNumber(index)}</span><span>${escapeHtml(page.title)}</span></a></li>`;
  };
  const lists = groupPages(pages)
    .map(({ group, pages: grouped }) => {
      const heading = group
        ? `<p class="sidebar-group">${escapeHtml(group)}</p>`
        : "";
      return `${heading}<ol>${grouped.map(item).join("")}</ol>`;
    })
    .join("\n");
  const manual = escapeHtml(text.manual);
  return `<nav class="sidebar" id="sidebar" aria-label="${manual}">
<div class="sidebar-head"><span>${manual}</span><span>${pages.length}</span><button class="menu-close" type="button" aria-label="${escapeHtml(text.closeManual)}"></button></div>
${lists}
${untranslatedList(input, current)}</nav>
<div class="scrim" aria-hidden="true"></div>`;
}

function headingList(page: RenderedPage): string {
  return page.headings
    .map(
      (heading) =>
        `<li data-depth="${heading.depth}"><a href="#${heading.id}">${escapeHtml(heading.title)}</a></li>`,
    )
    .join("");
}

function rail(page: RenderedPage, text: Text, lang: string): string {
  const title = escapeHtml(text.onThisPage);
  const toc = page.headings.length
    ? `<nav class="toc" aria-label="${title}"><p>${title}</p><ul${lang}>${headingList(page)}</ul></nav>`
    : "";
  return `<aside class="rail">${toc}<a class="to-top" href="#content">${escapeHtml(text.backToTop)}</a></aside>`;
}

function inlineToc(page: RenderedPage, text: Text, lang: string): string {
  return page.headings.length
    ? `<details class="toc-inline"><summary>${escapeHtml(text.onThisPage)}</summary><ul${lang}>${headingList(page)}</ul></details>`
    : "";
}

function pager(input: PageInput, index: number): string {
  const { pages, routes } = input;
  const { text, dir } = input.language ?? english;
  const [back, forward] = dir === "rtl" ? ["→", "←"] : ["←", "→"];
  const link = (offset: number, rel: string, label: string) => {
    const page = pages[index + offset];
    if (!page) return "";
    const number = pageNumber(index + offset);
    const caption =
      rel === "prev"
        ? `${back} ${label} · ${number}`
        : `${number} · ${label} ${forward}`;
    return `<a href="${routes.page(page.slug)}" rel="${rel}"><span>${caption}</span>${escapeHtml(page.title)}</a>`;
  };
  return `<nav class="pager" aria-label="${escapeHtml(text.pages)}">${link(-1, "prev", escapeHtml(text.previous))}${link(1, "next", escapeHtml(text.next))}</nav>`;
}

/** An option's words in the page's language, or else in the default one. */
function inLanguage(words: Words, input: PageInput): string {
  if (typeof words === "string") return words;
  const { options, language = english } = input;
  return words[language.code] ?? words[options.languages[0]] ?? "";
}

function footer(input: PageInput): string {
  const html = inLanguage(input.options.footer, input);
  return html && `<footer class="site-footer">${html}</footer>`;
}

/** Links that open a chat about the page; the chat reads its markdown from the site's URL. */
function askLinks(markdownUrl: string | undefined, text: Text): string {
  if (!markdownUrl) return "";
  const q = text.askPrompt.replace("{url}", () => markdownUrl);
  const chats = [
    [
      "ChatGPT",
      `https://chatgpt.com/?${new URLSearchParams({ hints: "search", q })}`,
    ],
    ["Claude", `https://claude.ai/new?${new URLSearchParams({ q })}`],
  ] as const;
  return chats
    .map(([name, href]) => {
      const label = escapeHtml(text.ask.replace("{name}", name));
      return `<a href="${escapeHtml(href)}" target="_blank" rel="noreferrer">${glyph("message")}${label}${glyph("arrowUpRight")}</a>`;
    })
    .join("");
}

/**
 * Copy page, and a menu of the page's other forms. The menu is a popover, so
 * it opens, dismisses and returns focus without script.
 */
function pageActions(
  markdown: string,
  markdownUrl: string | undefined,
  text: Text,
): string {
  return `<div class="page-actions"><button class="copy-page" type="button" data-markdown="${markdown}">${glyph("copy")}<span>${escapeHtml(text.copyPage)}</span></button><button class="page-menu-toggle" type="button" popovertarget="page-menu" aria-label="${escapeHtml(text.morePage)}">${glyph("chevronDown")}</button><div class="menu page-menu" id="page-menu" popover><a href="${markdown}">${glyph("markdown")}${escapeHtml(text.viewMarkdown)}</a>${askLinks(markdownUrl, text)}</div></div>`;
}

function updatedLine(date: string | undefined, language: Language): string {
  if (!date) return "";
  const shown = new Intl.DateTimeFormat(language.code, {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
  return `<p class="doc-updated">${escapeHtml(language.text.updated)} <time datetime="${date}">${shown}</time></p>`;
}

/** Where the page comes from: its source to edit and its last change. */
function pageMeta(
  editUrl: string | undefined,
  updated: string | undefined,
  language: Language,
): string {
  const edit = editUrl
    ? `<a class="doc-edit" href="${escapeHtml(editUrl)}" rel="noreferrer">${glyph("pencil")}${escapeHtml(language.text.edit)}</a>`
    : "";
  const meta = edit + updatedLine(updated, language);
  return meta ? `<div class="doc-meta">${meta}</div>` : "";
}

export interface ManualPageInput extends PageInput {
  slug: string;
  page: RenderedPage;
  /** The date, `YYYY-MM-DD`, the page's file was last committed. */
  updated?: string;
}

interface ManualParts {
  slug: string;
  title: string;
  main: string;
  /** Above the page, what the reader should know before it. */
  banner?: string;
  /** Beside the page. */
  aside?: string;
}

/** The body of a page with the manual's sidebar. */
function manualBody(
  input: PageInput,
  { slug, title, main, banner = "", aside = "" }: ManualParts,
): string {
  const { routes, pages, language = english } = input;
  const index = pages.findIndex((entry) => entry.slug === slug);
  const number = index === -1 ? "" : pageNumber(index);
  const first = routes.page(pages[0]?.slug ?? "");
  const manual = escapeHtml(language.text.manual);
  const actions = input.markdown
    ? pageActions(
        input.markdown,
        routes.absolute(input.markdown),
        language.text,
      )
    : "";
  return `${header(input, true)}${banner}
<div class="menu-bar"><button class="menu-button" type="button" aria-controls="sidebar" aria-expanded="false"><span class="menu-icon" aria-hidden="true"></span>${manual}</button><span class="menu-crumb">/ ${number} ${escapeHtml(title)}</span></div>
<div class="doc-layout">
${sidebar(input, slug)}
<main id="content" class="doc">
<div class="doc-head"><p class="crumb"><a href="${first}">${manual}</a>${number && ` / ${number}`}</p>${actions}</div>
${main}
</main>
${aside}
</div>
${footer(input)}`;
}

export function manualPage(input: ManualPageInput): string {
  const { options, routes, pages, slug, page, language = english } = input;
  const { text } = language;
  const borrowed = input.borrowed?.get(slug);
  const lang = borrowed ? ` ${written(borrowed.language)}` : "";
  const source = borrowed?.origin ?? slug;
  const editUrl = newerThan(input)
    ? undefined
    : repositoryFileUrl(options, "edit", `${source}.md`);
  const index = pages.findIndex((entry) => entry.slug === slug);
  const main = `${inlineToc(page, text, lang)}
<h1${lang}>${escapeHtml(page.title)}</h1>
<article class="prose"${lang}>
${withoutOldIslands(page.html, input, text)}
</article>
<footer class="doc-footer">${pageMeta(editUrl, input.updated, language)}${index === -1 ? "" : pager(input, index)}</footer>`;
  const author = { ...input, language: borrowed?.language ?? language };
  return document(
    {
      title: `${page.title} · ${options.title}`,
      description: page.summary,
      body: manualBody(input, {
        slug,
        title: page.title,
        main,
        banner: notice(input, borrowed !== undefined),
        aside: rail(page, text, lang),
      }),
      social: {
        title: page.title,
        url: routes.absolute(routes.page(slug)),
        image: shareImage(author, source),
      },
    },
    input,
  );
}

export interface AbsentPageInput extends PageInput {
  slug: string;
  title: string;
}

/** Stands where this version would have a page that only other versions have. */
export function absentPage(input: AbsentPageInput): string {
  const { options, slug, title, versions = [], language = english } = input;
  const { text } = language;
  const newest = versions.find((version) => version.has);
  const label =
    newest === versions[0]
      ? text.readLatest
      : text.readVersion.replace("{name}", () => newest?.name ?? "");
  const link = newest
    ? `<p><a class="btn btn-primary" href="${newest.url}">${escapeHtml(label)}</a></p>`
    : "";
  const main = `<h1>${escapeHtml(title)}</h1>
<div class="prose"><p>${escapeHtml(text.notInVersion)}</p>${link}</div>`;
  return document(
    {
      title: `${title} · ${options.title}`,
      description: "",
      body: manualBody(input, { slug, title, main }),
    },
    input,
  );
}

/**
 * The home page's text. An island that ends `index.md` stands beside the text
 * instead of under it.
 */
function homeMain(home: RenderedPage, input: PageInput): string {
  const { options, language = english } = input;
  const heading = `<h1>${escapeHtml(home.title || options.title)}</h1>`;
  const html = withoutOldIslands(home.html, input, language.text);
  const { body, island } = trailingIsland(html);
  if (!island)
    return `<main id="content" class="home">${heading}<div class="prose">
${html}</div></main>`;
  return `<main id="content" class="home home-split"><div class="home-text">${heading}<div class="prose">
${body}</div></div>${islandElement(island)}</main>`;
}

export interface HomePageInput extends PageInput {
  home?: RenderedPage;
  description: string;
}

/** The home page: the folder's `index.md`, or a link to the manual. */
export function homePage(input: HomePageInput): string {
  const { options, routes, pages, home } = input;
  const { text } = input.language ?? english;
  const first = routes.page(pages[0]?.slug ?? "");
  const main = home
    ? homeMain(home, input)
    : `<main id="content" class="not-found"><h1>${escapeHtml(options.title)}</h1><p><a href="${first}">${escapeHtml(text.readManual)}</a></p></main>`;
  const body = `${header(input, false)}${notice(input)}
${main}
${footer(input)}`;
  return document(
    {
      title: options.title,
      description: input.description,
      body,
      social: {
        title: options.title,
        url: routes.absolute(routes.home),
        image: shareImage(input),
      },
    },
    input,
  );
}

export function notFoundPage(input: PageInput): string {
  const { options, routes, pages } = input;
  const { text } = input.language ?? english;
  const items = pages
    .map(
      (page) =>
        `<li><a href="${routes.page(page.slug)}">${escapeHtml(page.title)}</a></li>`,
    )
    .join("");
  const title = escapeHtml(text.notFound);
  const body = `${header(input, false)}${notice(input)}
<main id="content" class="not-found"><h1>${title}</h1><p>${escapeHtml(text.pagesExist)}</p><ul>${items}</ul></main>
${footer(input)}`;
  return document(
    { title: `${text.notFound} · ${options.title}`, description: "", body },
    input,
  );
}
