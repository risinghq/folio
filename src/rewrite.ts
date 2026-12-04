import { Marked, type Token, type Tokens } from "marked";

import { rewriteHtml } from "./links.ts";

export interface Rewriter {
  link: (href: string) => string;
  /** Where an image or another embedded file is. */
  asset: (href: string) => string;
  /** Stands in for a block, or leaves it when undefined. */
  block?: (block: Token) => string | undefined;
}

function rewriteToken(token: Token, { link, asset }: Rewriter): string {
  if (token.type === "html") return rewriteHtml(token.raw, link, asset);
  if (token.type === "def") {
    const { tag, href, raw } = token as Tokens.Def;
    // Markdown without footnotes reads `[^1]: word` as a link's address.
    if (tag.startsWith("^")) return raw;
    const at = raw.indexOf(href, raw.indexOf("]:"));
    if (at === -1) return raw;
    return raw.slice(0, at) + link(href) + raw.slice(at + href.length);
  }
  if (token.type !== "link" && token.type !== "image") return token.raw;
  const { href } = token as Tokens.Link | Tokens.Image;
  const target = token.type === "image" ? asset(href) : link(href);
  return token.raw.replace(`](${href}`, () => `](${target}`);
}

/** Markdown with the addresses of its links and images replaced, and the rest as written. */
export function rewriteMarkdown(markdown: string, to: Rewriter): string {
  const marked = new Marked();
  return marked
    .lexer(markdown)
    .map((block) => {
      if (block.type === "code") return block.raw;
      const replaced = to.block?.(block);
      if (replaced !== undefined) return replaced;
      let raw = block.raw;
      let from = 0;
      marked.walkTokens([block], (token) => {
        const written = token.type === "codespan";
        const rewritten = written ? token.raw : rewriteToken(token, to);
        if (!written && rewritten === token.raw) return;
        const at = raw.indexOf(token.raw, from);
        if (at === -1) return;
        raw = raw.slice(0, at) + rewritten + raw.slice(at + token.raw.length);
        // A link can hold an image, so the search goes on inside it.
        from = token.type === "link" ? at : at + rewritten.length;
      });
      return raw;
    })
    .join("");
}
