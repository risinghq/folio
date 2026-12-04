import { posix } from "node:path";

import { replaceComments } from "./comments.ts";
import { splitFrontmatter } from "./markdown.ts";
import { rewriteMarkdown } from "./rewrite.ts";

const { dirname, join, relative } = posix;

/** A link written in folder `from`, as a file in folder `to` writes it. */
function moveLink(href: string, from: string, to: string): string {
  const [path = ""] = /^[^?#]*/.exec(href) ?? [];
  if (!path || /^(?:\/|[a-z][a-z0-9+.-]*:)/i.test(path)) return href;
  return join(relative(to, from), path) + href.slice(path.length);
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
      moveLink(href, dirname(target), dirname(file));
    return rewriteMarkdown(whole.trimEnd(), { link: move, asset: move });
  });
}
