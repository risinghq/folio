import type { Token, TokenizerAndRendererExtension } from "marked";

import { escapeHtml } from "./strings.ts";
import type { Text } from "./text.ts";

/**
 * A note: `[^name]: text`, with lines that wrap and blocks indented under it.
 * A line that starts another block ends it.
 */
const definition =
  /^\[\^([^\]\s]+)\]:[ \t]*(.*(?:\n+ {2,}\S.*|\n(?!\[\^|#|>|:::|```|~~~|[-*+] |\d+[.)] )\S.*)*)(?:\n+|$)/;

/**
 * Footnotes for one page. A note is numbered when the page first cites it,
 * and `list` renders the cited ones after the page is parsed.
 */
export function footnotes(words: Text): {
  extensions: TokenizerAndRendererExtension[];
  list: (parse: (tokens: Token[]) => string) => string;
} {
  const notes = new Map<string, Token[]>();
  const cited: string[] = [];

  const note: TokenizerAndRendererExtension = {
    name: "footnote",
    level: "block",
    start: (src) => {
      const index = /\n\[\^[^\]\s]+\]:/.exec(src)?.index;
      return index === undefined ? undefined : index + 1;
    },
    tokenizer(src) {
      const match = definition.exec(src);
      if (!match) return undefined;
      const tokens = this.lexer.blockTokens(
        (match[2] ?? "").replace(/^ {1,4}/gm, ""),
      );
      notes.set(match[1] ?? "", tokens);
      return { type: "footnote", raw: match[0], tokens };
    },
    renderer: () => "",
  };

  // marked reads a page's blocks before any of its inline text, so every
  // note is known here, also one that follows its first mention.
  const mark: TokenizerAndRendererExtension = {
    name: "footnoteMark",
    level: "inline",
    start: (src) => {
      const index = src.indexOf("[^");
      return index === -1 ? undefined : index;
    },
    tokenizer(src) {
      const match = /^\[\^([^\]\s]+)\]/.exec(src);
      if (!match || !notes.has(match[1] ?? "")) return undefined;
      return { type: "footnoteMark", raw: match[0], note: match[1] };
    },
    renderer(token) {
      const name = token.note as string;
      const first = !cited.includes(name);
      if (first) cited.push(name);
      const number = cited.indexOf(name) + 1;
      const id = first ? ` id="fnref-${number}"` : "";
      return `<sup><a href="#fn-${number}"${id}>${number}</a></sup>`;
    },
  };

  return {
    extensions: [note, mark],
    list(parse) {
      let items = "";
      // Rendering a note can cite another, which then joins the list.
      for (let index = 0; index < cited.length; index++) {
        const html = parse(notes.get(cited[index] ?? "") ?? []).trimEnd();
        const back = `<a class="footnote-back" href="#fnref-${index + 1}" aria-label="${escapeHtml(words.backToText)}">↩︎</a>`;
        const body = html.endsWith("</p>")
          ? `${html.slice(0, -"</p>".length)} ${back}</p>`
          : `${html}${back}`;
        items += `<li id="fn-${index + 1}">${body}</li>`;
      }
      return items
        ? `<section class="footnotes" aria-label="${escapeHtml(words.footnotes)}"><ol>${items}</ol></section>\n`
        : "";
    },
  };
}
