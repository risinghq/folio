import { Marked, type Token, type Tokens } from "marked";

import { codeLabel, highlightFence } from "./code.ts";
import {
  callout,
  containers,
  expandPackages,
  type CalloutKind,
} from "./containers.ts";
import { footnotes } from "./footnotes.ts";
import {
  resolveAsset,
  resolveLink,
  rewriteHtml,
  type LinkContext,
  type LinkTarget,
} from "./links.ts";
import { escapeHtml, plain, slugify } from "./strings.ts";
import { english, type Text } from "./text.ts";

/**
 * A page's shape other than the manual's: `home` has no sidebar, and `wide`
 * gives the column of contents to the page.
 */
const layouts = ["home", "wide"] as const;

export type Layout = (typeof layouts)[number];

export interface Heading {
  id: string;
  title: string;
  depth: number;
}

export interface RenderedPage {
  /** The page's `#` heading, as plain text. */
  title: string;
  /** The page's first paragraph, as plain text: its meta description. */
  summary: string;
  /** The article body, without the `#` heading. */
  html: string;
  /** The `##` and `###` headings, in order. */
  headings: Heading[];
  /** The island names the page mounts, in order. */
  islands: string[];
  /** The docs folder's images the page shows or links to, relative to the folder. */
  files: string[];
  /** The links that work only if the site serves `path`, as the page writes them. */
  siteLinks: { href: string; path: string }[];
  /** Who the frontmatter says wrote the page. `false` credits nobody. */
  authors: string[] | false;
  layout?: Layout;
}

export interface RenderContext extends LinkContext {
  /**
   * The pixel size of a docs folder image. The `<img>` carries it so the page
   * keeps the image's space before it loads.
   */
  imageSize?: (file: string) => { width: number; height: number };
  /** Renders a paragraph of nothing but links as a row of buttons. */
  actions?: boolean;
  /** The words of callouts and code blocks. English when unset. */
  text?: Text;
}

const frontmatterBlock = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

function unquote(value: string): string {
  if (/^".*"$/.test(value)) {
    try {
      return JSON.parse(value) as string;
    } catch {
      return value.slice(1, -1);
    }
  }
  if (/^'.*'$/.test(value)) return value.slice(1, -1).replaceAll("''", "'");
  return value;
}

/**
 * A page's leading YAML frontmatter and the markdown after it. `fields`
 * holds the top-level keys with a one-line value; nested and block values
 * are left out.
 */
export function splitFrontmatter(source: string): {
  fields: Record<string, string>;
  body: string;
} {
  const match = frontmatterBlock.exec(source);
  if (!match) return { fields: {}, body: source };
  const fields: Record<string, string> = {};
  for (const line of (match[1] ?? "").split(/\r?\n/)) {
    const field = /^([A-Za-z][\w-]*):[ \t]+([^|>\s].*?)\s*$/.exec(line);
    if (field) fields[field[1] ?? ""] = unquote(field[2] ?? "");
  }
  const body = source.slice(match[0].length).replace(/^(?:[ \t]*\r?\n)+/, "");
  return { fields, body };
}

/** A frontmatter list on one line, such as `a, b` or `[a, b]`. */
export function listOf(value = ""): string[] {
  return value
    .replace(/^\[(.*)\]$/, "$1")
    .split(",")
    .map((item) => unquote(item.trim()))
    .filter(Boolean);
}

function layoutOf(name: string | undefined): Layout | undefined {
  const layout = layouts.find((each) => each === name);
  if (name && !layout)
    throw new Error(
      `folio: no layout is named "${name}". Use ${layouts.join(" or ")}`,
    );
  return layout;
}

const alertMarker = /^\[!(note|tip|important|warning|caution)\][ \t]*(?:\n|$)/i;

/** `<!-- island NAME -->` on its own line places a mounted component. */
export const islandComment = /^<!--\s*island\s+([a-z0-9-]+)\s*-->\s*$/;

/** The element a page's island mounts into. */
export function islandElement(name: string): string {
  return `<div class="island" data-island="${name}"></div>`;
}

/** A page's HTML with `content` in place of each island. */
export function replaceIslands(html: string, content: string): string {
  return html.replace(
    /<div class="island" data-island="[a-z0-9-]+"><\/div>/g,
    () => content,
  );
}

const lastIsland = /<div class="island" data-island="([a-z0-9-]+)"><\/div>\s*$/;

/** Splits off the island a page's HTML ends with, when it ends with one. */
export function trailingIsland(html: string): {
  body: string;
  island?: string;
} {
  const match = lastIsland.exec(html);
  if (!match) return { body: html };
  return { body: html.slice(0, match.index), island: match[1] };
}

/**
 * A page's `#` heading and the first paragraph after it. The frontmatter's
 * `title` stands in for a missing heading, and its `description` for the text.
 */
function headOf(fields: Record<string, string>, tokens: Token[]) {
  const at = tokens.findIndex(
    (token) => token.type === "heading" && token.depth === 1,
  );
  const heading = tokens[at] as Tokens.Heading | undefined;
  const title = heading ? plain(heading.text) : (fields.title ?? "");
  const text = title
    ? tokens
        .slice(fields.title ? 0 : at + 1)
        .find((token) => token.type === "paragraph")
    : undefined;
  const summary = text ? plain((text as Tokens.Paragraph).text) : "";
  return { title, summary: fields.description ?? summary };
}

/** The title and summary of a page that is not rendered. */
export function pageHead(markdown: string): { title: string; summary: string } {
  const { fields, body } = splitFrontmatter(markdown);
  const marked = new Marked({
    extensions: [containers(english.text, () => "")],
  });
  return headOf(fields, marked.lexer(body));
}

/**
 * Renders a page. Highlighting is the one async step: the page's fences are
 * highlighted together, each grammar loading once, before the synchronous
 * parse places them.
 */
export async function renderPage(
  markdown: string,
  context: RenderContext,
): Promise<RenderedPage> {
  const { text: words = english.text } = context;
  const ids = new WeakMap<Tokens.Heading, string>();
  const used = new Set<string>();
  const highlighted = new WeakMap<Tokens.Code, string>();
  const alerts = new WeakMap<Tokens.Blockquote, CalloutKind>();
  const headings: Heading[] = [];
  const islands: string[] = [];
  const files: string[] = [];
  const siteLinks: RenderedPage["siteLinks"] = [];
  const { fields, body } = splitFrontmatter(markdown);
  const layout = layoutOf(fields.layout);
  const actions = context.actions || layout === "home";

  /** A heading's id, which no other heading of the page has. */
  function headingId(heading: Tokens.Heading): string {
    const known = ids.get(heading);
    if (known !== undefined) return known;
    // A heading can be all symbols, as `>` is.
    const base = slugify(plain(heading.text)) || "section";
    let id = base;
    for (let count = 1; used.has(id); count++) id = `${base}-${count}`;
    used.add(id);
    ids.set(heading, id);
    return id;
  }

  /** Notes what a link needs the site to serve. */
  function track(href: string, target: LinkTarget): LinkTarget {
    const { file, sitePath } = target;
    if (file && !files.includes(file)) files.push(file);
    if (sitePath !== undefined) siteLinks.push({ href, path: sitePath });
    return target;
  }
  const linkTo = (href: string) => track(href, resolveLink(href, context));
  const assetAt = (href: string) => track(href, resolveAsset(href, context));

  function codeFigure(token: Tokens.Code): string {
    const html = highlighted.get(token);
    if (html === undefined)
      throw new Error("folio: a code block was not highlighted");
    return `<figure class="code"><figcaption><span>${escapeHtml(codeLabel(token.lang))}</span><button class="copy" type="button">${escapeHtml(words.copy)}</button></figcaption>${html}</figure>`;
  }

  const notes = footnotes(words);
  const marked: Marked = new Marked({
    extensions: [containers(words, codeFigure), ...notes.extensions],
    renderer: {
      code(token: Tokens.Code) {
        return `${codeFigure(token)}\n`;
      },
      blockquote(token: Tokens.Blockquote): string {
        const kind = alerts.get(token);
        const inner = this.parser.parse(token.tokens);
        if (!kind) return `<blockquote>\n${inner}</blockquote>\n`;
        return callout(kind, escapeHtml(words[kind]), inner);
      },
      html({ text }: Tokens.HTML | Tokens.Tag) {
        const island = islandComment.exec(text.trim())?.[1];
        if (!island)
          return rewriteHtml(
            text,
            (href) => linkTo(href).url,
            (href) => assetAt(href).url,
          );
        islands.push(island);
        return `${islandElement(island)}\n`;
      },
      link({ href, title: linkTitle, tokens }: Tokens.Link) {
        const { url } = linkTo(href);
        const offsite = /^https?:/.test(url);
        const attrs = [
          `href="${escapeHtml(url)}"`,
          linkTitle ? `title="${escapeHtml(linkTitle)}"` : "",
          offsite ? 'rel="noreferrer"' : "",
        ]
          .filter(Boolean)
          .join(" ");
        return `<a ${attrs}>${this.parser.parseInline(tokens)}</a>`;
      },
      image({ href, title: imageTitle, text }: Tokens.Image) {
        const { url, file } = assetAt(href);
        const size = file ? context.imageSize?.(file) : undefined;
        const attrs = [
          `src="${escapeHtml(url)}"`,
          `alt="${escapeHtml(text)}"`,
          imageTitle ? `title="${escapeHtml(imageTitle)}"` : "",
          size ? `width="${size.width}" height="${size.height}"` : "",
          'loading="lazy"',
        ]
          .filter(Boolean)
          .join(" ");
        return `<img ${attrs}>`;
      },
      paragraph({ tokens }: Tokens.Paragraph) {
        const inner = this.parser.parseInline(tokens);
        const links = tokens.filter((token) => token.type === "link");
        const onlyLinks =
          links.length > 0 &&
          tokens.every(
            (token) =>
              token.type === "link" ||
              (token.type === "text" && token.raw.trim() === ""),
          );
        if (!actions || !onlyLinks) return `<p>${inner}</p>\n`;
        const buttons = links
          .map((token, index) =>
            this.parser
              .parseInline([token])
              .replace(
                "<a ",
                `<a class="btn ${index === 0 ? "btn-primary" : "btn-ghost"}" `,
              ),
          )
          .join("");
        return `<p class="actions">${buttons}</p>\n`;
      },
      table(token: Tokens.Table) {
        const cell = (entry: Tokens.TableCell, tag: string) => {
          const align = entry.align ? ` style="text-align:${entry.align}"` : "";
          return `<${tag}${align}>${this.parser.parseInline(entry.tokens)}</${tag}>`;
        };
        const head = token.header.map((entry) => cell(entry, "th")).join("");
        const rows = token.rows
          .map(
            (row) =>
              `<tr>${row.map((entry) => cell(entry, "td")).join("")}</tr>`,
          )
          .join("");
        return `<div class="table"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>\n`;
      },
      heading(token: Tokens.Heading) {
        if (token.depth === 1) return "";
        const id = headingId(token);
        const inner = this.parser.parseInline(token.tokens);
        return `<h${token.depth} id="${id}"><a class="anchor" href="#${id}">${inner}</a></h${token.depth}>\n`;
      },
    },
  });

  const tokens = marked.lexer(body);
  // The page's own headings choose their ids before those inside a container.
  for (const token of tokens) {
    if (token.type !== "heading" || token.depth === 1) continue;
    const heading = token as Tokens.Heading;
    const id = headingId(heading);
    if (heading.depth <= 3)
      headings.push({ id, title: plain(heading.text), depth: heading.depth });
  }

  // A GitHub alert's marker shares a paragraph with its first line, so the
  // rest is lexed again here, before its code blocks are collected.
  const fences: Tokens.Code[] = [];
  marked.walkTokens(tokens, (token) => {
    if (token.type === "blockquote") {
      const quote = token as Tokens.Blockquote;
      const first = quote.tokens[0];
      const alert =
        first?.type === "paragraph" ? alertMarker.exec(first.raw) : null;
      if (!first || !alert) return;
      const rest = first.raw.slice(alert[0].length);
      quote.tokens = [
        ...(rest.trim() ? marked.lexer(rest) : []),
        ...quote.tokens.slice(1),
      ];
      alerts.set(quote, (alert[1] ?? "").toLowerCase() as CalloutKind);
    }
    // marked then walks the blocks this makes.
    if (token.type === "code") expandPackages(token as Tokens.Code);
    if (token.type === "code") fences.push(token as Tokens.Code);
  });
  await Promise.all(
    fences.map(async (fence) => {
      highlighted.set(fence, await highlightFence(fence.text, fence.lang));
    }),
  );

  const main = marked.parser(tokens);
  const html = main + notes.list((note) => marked.parser(note));
  return {
    ...headOf(fields, tokens),
    html,
    headings,
    islands,
    files,
    siteLinks,
    authors: fields.authors !== "false" && listOf(fields.authors),
    ...(layout && { layout }),
  };
}
