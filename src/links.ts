import { posix } from "node:path";

import type { PageEntry } from "./manual.ts";

export interface LinkContext {
  pages: PageEntry[];
  /** The route of a manual page. */
  pageUrl: (slug: string) => string;
  /** The URL the site serves a file of the docs folder at. */
  fileUrl: (file: string) => string;
  /** The URL of a path under the site's home. */
  siteUrl: (path: string) => string;
  /** Whether a path, relative to the docs folder, exists in the checkout. */
  hasFile: (file: string) => boolean;
  /** Where a file the site does not serve opens, such as GitHub, if anywhere. */
  sourceUrl: (file: string) => string | undefined;
  /** The slug of the page the link is on. Relative links resolve from its folder. */
  slug?: string;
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

/** A relative path as seen from the docs folder, from the page `slug`. */
function fromPage(path: string, slug = "index"): string {
  return posix.join(posix.dirname(slug), path);
}

function onSite(path: string, suffix: string, context: LinkContext) {
  const sitePath = path.startsWith("/")
    ? posix.normalize(path.slice(1))
    : posix.join("docs", fromPage(path, context.slug));
  return { url: `${context.siteUrl(sitePath)}${suffix}`, sitePath };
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
  const file = path.startsWith("/")
    ? posix.normalize(path.slice(1))
    : fromPage(path, context.slug);
  const name = file.replace(/\.(?:md|html)$/, "").replace(/\/$/, "");
  const page = [name, `${name}/index`].find((slug) =>
    context.pages.some((entry) => entry.slug === slug),
  );
  if (page) return { url: `${context.pageUrl(page)}${suffix}` };
  if (name === "." || name === "index")
    return { url: `${context.siteUrl("")}${suffix}` };
  if (context.hasFile(file)) {
    if (docsFile.test(file))
      return { url: `${context.fileUrl(file)}${suffix}`, file };
    const source = context.sourceUrl(file);
    if (source) return { url: `${source}${suffix}` };
  }
  return onSite(path, suffix, context);
}

/** What an image or another embedded file shows: an image of the docs folder, or a path of the site. */
export function resolveAsset(href: string, context: LinkContext): LinkTarget {
  const { path, suffix } = split(href);
  if (!path || external.test(href)) return { url: href };
  const file = path.startsWith("/")
    ? undefined
    : docsFile.exec(fromPage(path, context.slug))?.[1];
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
