import { posix } from "node:path";

export interface LinkContext {
  /** The manual page each docs folder path, without `.md`, opens. */
  pages: Map<string, string>;
  /** The route of a manual page. */
  pageUrl: (slug: string) => string;
  /** The URL the site serves a file of the docs folder at. */
  fileUrl: (file: string) => string;
  /** The home page of the language in a folder, such as `es/` or `""`. */
  homeUrl: (folder: string) => string;
  /** The URL of a path under the site's home. */
  siteUrl: (path: string) => string;
  /** Whether a path, relative to the docs folder, exists in the checkout. */
  hasFile: (file: string) => boolean;
  /** Where a file the site does not serve opens, such as GitHub, if anywhere. */
  sourceUrl: (file: string) => string | undefined;
  /** The slug of the page the link is on. Relative links resolve from its folder. */
  slug?: string;
  /** The folder of the page's language, such as `es/`, if it has one. */
  folder?: string;
  /** Every language's folder, the ones to look in first at the start. */
  folders?: string[];
}

export interface LinkTarget {
  url: string;
  /** The docs folder image the site must serve for the link to work. */
  file?: string;
  /** The path under the site's home that something else must serve. */
  sitePath?: string;
}

/** An image path inside the docs folder, such as `shots/home.png`. */
export const docsFile =
  /^(?:\.\/)?((?:[\w-]+\/)*[\w-]+\.(?:png|jpe?g|gif|svg|webp|avif))$/;

const external = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

function split(href: string): { path: string; suffix: string } {
  const at = href.search(/[?#]/);
  return at === -1
    ? { path: href, suffix: "" }
    : { path: href.slice(0, at), suffix: href.slice(at) };
}

/** Where a link goes, as seen from the folder of the page's language. */
function inLanguage(path: string, context: LinkContext): string {
  const { folder = "", slug = `${folder}index` } = context;
  return path.startsWith("/")
    ? posix.normalize(path.slice(1))
    : posix.join(posix.dirname(slug.slice(folder.length)), path);
}

/**
 * The docs folder paths a link can mean, best first. A link also resolves as
 * if it stood on the same page in another language, so a copied page keeps its
 * links and images.
 */
function places(path: string, context: LinkContext): string[] {
  const { folder = "", folders = [""] } = context;
  const file = inLanguage(path, context);
  return [...new Set([folder, ...folders])].map((name) =>
    posix.join(name, file),
  );
}

function onSite(path: string, suffix: string, context: LinkContext) {
  const place = inLanguage(path, context);
  const sitePath = path.startsWith("/") ? place : posix.join("docs", place);
  return { url: `${context.siteUrl(sitePath)}${suffix}`, sitePath };
}

/** What folio knows at a docs folder path, or none. */
function known(file: string, context: LinkContext): LinkTarget | undefined {
  const name = file.replace(/\.(?:md|html)$/, "").replace(/\/$/, "");
  const page = [name, `${name}/index`, `${name}/README`]
    .map((path) => context.pages.get(path))
    .find((slug) => slug !== undefined);
  if (page) return { url: context.pageUrl(page) };
  const { folders = [""] } = context;
  const home = folders.find((folder) =>
    [posix.join(folder, "index"), folder.slice(0, -1) || "."].includes(name),
  );
  if (home !== undefined) return { url: context.homeUrl(home) };
  if (!context.hasFile(file)) return undefined;
  if (docsFile.test(file)) return { url: context.fileUrl(file), file };
  const source = context.sourceUrl(file);
  return source ? { url: source } : undefined;
}

/**
 * Where a link goes: a manual page, the home page, an image of the docs
 * folder, any other file of the checkout on its web host, or else a path of
 * the site. A link that starts with `/` resolves from the docs folder, with
 * or without `.md`, as VitePress reads it.
 */
export function resolveLink(href: string, context: LinkContext): LinkTarget {
  const { path, suffix } = split(href);
  if (!path || external.test(href)) return { url: href };
  for (const place of places(path, context)) {
    const target = known(place, context);
    if (target) return { ...target, url: `${target.url}${suffix}` };
  }
  return onSite(path, suffix, context);
}

/**
 * What an image or another embedded file shows: an image of the docs folder, or
 * a path of the site. A path that starts with `/` is a public file unless the
 * docs folder has it.
 */
export function resolveAsset(href: string, context: LinkContext): LinkTarget {
  const { path, suffix } = split(href);
  if (!path || external.test(href)) return { url: href };
  const images = places(path, context).filter((place) => docsFile.test(place));
  const file =
    images.find(context.hasFile) ??
    (path.startsWith("/") ? undefined : images[0]);
  if (file) return { url: `${context.fileUrl(file)}${suffix}`, file };
  return onSite(path, suffix, context);
}

// Comments, scripts and styles match whole, so no tag is read inside them.
const htmlTag =
  /<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>|<[a-z](?:"[^"]*"|'[^']*'|[^'">])*>/gi;
const urlAttribute = /(\s)(href|src|srcset|poster)=("[^"]*"|'[^']*')/gi;

/** Replaces the URLs raw HTML links to and embeds. */
export function rewriteHtml(
  html: string,
  link: (href: string) => string,
  asset: (href: string) => string,
): string {
  const rewrite = (name: string, value: string) => {
    if (name === "href") return link(value);
    if (name !== "srcset") return asset(value);
    return value
      .trim()
      .split(/,\s+/)
      .map((candidate) => candidate.replace(/^\S+/, asset))
      .join(", ");
  };
  return html.replace(htmlTag, (tag: string, skipped?: string) =>
    skipped || tag.startsWith("<!--")
      ? tag
      : tag.replace(
          urlAttribute,
          (_, space: string, name: string, quoted: string) => {
            const value = quoted.slice(1, -1).replaceAll("&amp;", "&");
            const url = rewrite(name.toLowerCase(), value);
            const quote = quoted.charAt(0);
            return `${space}${name}=${quote}${url.replaceAll("&", "&amp;")}${quote}`;
          },
        ),
  );
}
