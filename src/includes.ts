import { posix } from "node:path";

import { replaceComments } from "./comments.ts";
import { splitFrontmatter } from "./markdown.ts";
import { rewriteMarkdown } from "./rewrite.ts";

const { dirname, join, relative } = posix;

/** A link with its path changed, when the path is relative. */
function movePath(href: string, move: (path: string) => string): string {
  const [path = ""] = /^[^?#]*/.exec(href) ?? [];
  if (!path || /^(?:\/|[a-z][a-z0-9+.-]*:)/i.test(path)) return href;
  return move(path) + href.slice(path.length);
}

/**
 * The Markdown of `file`, which is outside the docs folder, as the page `slug`
 * would write it. `rawUrl` is where the repository's host serves an image.
 */
export function adoptFile(
  markdown: string,
  file: string,
  slug: string,
  docsPath: string,
  rawUrl: (file: string) => string | undefined,
): string {
  // From the repository's root, so a link back into the docs folder is a short one.
  const docs = join("/", docsPath);
  const place = (path: string) => join(docs, dirname(file), path);
  const link = (path: string) =>
    relative(join(docs, dirname(slug)), place(path)) || ".";
  const asset = (path: string) => {
    const inDocs = relative(docs, place(path));
    return (inDocs.startsWith("../") && rawUrl(inDocs)) || link(path);
  };
  return rewriteMarkdown(markdown, {
    link: (href) => movePath(href, link),
    asset: (href) => movePath(href, asset),
  });
}

/**
 * Puts each file that `<!-- include path.md -->` names in place of the
 * comment. Its links and images still resolve from its own folder. Paths are
 * relative to the docs folder, and `read` gives none for a missing file.
 */
export function expandIncludes(
  markdown: string,
  file: string,
  read: (file: string) => string | undefined,
  opened: string[] = [file],
): string {
  return replaceComments(markdown, "include", (path) => {
    const target = path.startsWith("/")
      ? join(path.slice(1))
      : join(dirname(file), path);
    if (opened.includes(target))
      throw new Error(`folio: ${file} includes ${target}, which includes it`);
    const inside = target.endsWith(".md") && !target.startsWith("../");
    const text = inside ? read(target) : undefined;
    if (text === undefined)
      throw new Error(
        `folio: ${file} includes "${path}", which is not a Markdown file of the docs folder`,
      );
    const { body } = splitFrontmatter(text);
    const whole = expandIncludes(body, target, read, [...opened, target]);
    const move = (href: string) =>
      movePath(href, (linked) =>
        join(relative(dirname(file), dirname(target)), linked),
      );
    return rewriteMarkdown(whole.trimEnd(), { link: move, asset: move });
  });
}
