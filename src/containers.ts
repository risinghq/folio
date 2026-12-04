import type {
  Parser,
  Token,
  TokenizerAndRendererExtension,
  Tokens,
} from "marked";

import { codeLabel } from "./code.ts";
import { layerStack } from "./layers.ts";
import { packageCommands } from "./packages.ts";
import { escapeHtml, plain } from "./strings.ts";
import type { Text } from "./text.ts";

/** The callouts a `::: kind` container or a GitHub `> [!KIND]` alert makes. */
const calloutKinds = [
  "note",
  "info",
  "tip",
  "important",
  "warning",
  "caution",
  "danger",
  "details",
] as const;

export type CalloutKind = (typeof calloutKinds)[number];

const isCallout = (kind: string): kind is CalloutKind =>
  (calloutKinds as readonly string[]).includes(kind);

/** A callout of `kind`. `title` is HTML. */
export function callout(
  kind: CalloutKind,
  title: string,
  inner: string,
): string {
  if (kind === "details")
    return `<details class="callout" data-kind="details"><summary>${title}</summary>${inner}</details>\n`;
  return `<div class="callout" data-kind="${kind}" role="note"><p class="callout-title">${title}</p>${inner}</div>\n`;
}

interface ContainerToken extends Tokens.Generic {
  kind: string;
  label: Token[];
  tokens: Token[];
}

/** Renders a container from its label's HTML and its tokens. */
type ContainerRenderer = (
  label: string,
  tokens: Token[],
  parser: Parser,
) => string;

/** The items of the lists a container holds. */
function listItems(kind: string, tokens: Token[]): Tokens.ListItem[] {
  const items = tokens
    .filter((token): token is Tokens.List => token.type === "list")
    .flatMap((list) => list.items);
  if (items.length === 0)
    throw new Error(`folio: \`::: ${kind}\` holds no list`);
  return items;
}

const firstLine = (item: Tokens.ListItem) => item.text.split("\n")[0];

/**
 * Splits an item that opens with a bold name or a link from what follows it.
 * The colon, period or dash between the two belongs to the list, so it goes.
 */
function splitItem(
  item: Tokens.ListItem,
  type: "strong" | "link",
): { opening: Tokens.Strong | Tokens.Link; rest: Token[] } | undefined {
  const [first, ...blocks] = item.tokens as Tokens.Generic[];
  const [opening, ...inline] = first?.tokens ?? [];
  if (opening?.type !== type) return undefined;
  const next = inline[0];
  if (next?.type === "text") {
    const text = (next as Tokens.Text).text.replace(/^[\s.:–—-]+/, "");
    inline.splice(0, 1, ...(text ? [{ ...next, text }] : []));
  }
  const paragraph = (tokens: Token[]): Token => ({
    type: "paragraph",
    raw: "",
    text: "",
    tokens,
  });
  return {
    opening: opening as Tokens.Strong | Tokens.Link,
    rest: [
      ...(inline.length > 0 ? [paragraph(inline)] : []),
      ...blocks.map((block) =>
        block.type === "text" ? paragraph(block.tokens ?? []) : block,
      ),
    ],
  };
}

/** Radio tabs: `input:checked + label + *` shows a panel with no script. */
function radioTabs(
  kind: string,
  id: string,
  tabs: { label: string; panel: string }[],
): string {
  const html = tabs.map(({ label, panel }, index) => {
    const input = `${id}-${index}`;
    return `<input type="radio" name="${id}" id="${input}"${index === 0 ? " checked" : ""}><label for="${input}">${label}</label>${panel}`;
  });
  return `<div class="${kind}">${html.join("")}</div>\n`;
}

/**
 * The VitePress containers of one page: `::: kind label`, markdown, then
 * `:::`. A container holding another opens and closes with a longer run of
 * colons. `codeFigure` renders a fenced block.
 */
export function containers(
  words: Text,
  codeFigure: (token: Tokens.Code) => string,
): TokenizerAndRendererExtension {
  let groups = 0;

  const renderers: Record<string, ContainerRenderer> = {
    "code-group": (_label, tokens) =>
      radioTabs(
        "code-group",
        `code-group-${++groups}`,
        tokens
          .filter((token): token is Tokens.Code => token.type === "code")
          .map((token) => ({
            label: escapeHtml(codeLabel(token.lang)),
            panel: codeFigure(token),
          })),
      ),

    /** Each item of the list is a tab, and its bold opening the tab's name. */
    tabs(_label, tokens, parser) {
      const id = `tabs-${++groups}`;
      const tabs = listItems("tabs", tokens).map((item) => {
        const tab = splitItem(item, "strong");
        if (!tab)
          throw new Error(
            `folio: a tab starts with its name in bold: "${firstLine(item)}"`,
          );
        const name = plain(tab.opening.text).replace(/[.:]$/, "");
        return {
          label: escapeHtml(name),
          panel: `<div class="tab">${parser.parse(tab.rest)}</div>`,
        };
      });
      return radioTabs("tabs", id, tabs);
    },

    /** Each item of the list is a card that opens its link. */
    cards(_label, tokens, parser) {
      const cards = listItems("cards", tokens).map((item) => {
        const card = splitItem(item, "link");
        if (!card)
          throw new Error(
            `folio: a card starts with a link: "${firstLine(item)}"`,
          );
        return `<li>${parser.parseInline([card.opening])}${parser.parse(card.rest)}</li>`;
      });
      return `<ul class="cards">${cards.join("")}</ul>\n`;
    },

    steps(_label, tokens, parser) {
      if (!tokens.some((token) => token.type === "list" && token.ordered))
        throw new Error("folio: `::: steps` holds no numbered list");
      return `<div class="steps">${parser.parse(tokens)}</div>\n`;
    },

    /** Each item of the list is a layer, and its own list the parts. */
    layers(label, tokens, parser) {
      const stack = listItems("layers", tokens).map((item) => {
        const name = /^\*\*(.+?)[.:]?\*\*/.exec(item.text)?.[1];
        if (!name)
          throw new Error(
            `folio: a layer starts with its name in bold: "${firstLine(item)}"`,
          );
        const parts = item.tokens.find((token) => token.type === "list");
        return {
          name: escapeHtml(plain(name)),
          parts: (parts as Tokens.List | undefined)?.items.length ?? 0,
          html: parser.parse(item.tokens),
        };
      });
      const id = `layers-${++groups}`;
      return layerStack(id, label, escapeHtml(words.layers), stack);
    },
  };

  return {
    name: "container",
    level: "block",
    // marked passes `src` without its first character, so `^` would match
    // the colons after an opening backtick, as in `::: tip`.
    start: (src) => {
      const index = /\n:{3,}/.exec(src)?.index;
      return index === undefined ? undefined : index + 1;
    },
    tokenizer(src) {
      const match =
        /^(:{3,})[ \t]*([a-z-]+)[ \t]*(.*)\n((?:[\s\S]*?\n)?)\1[ \t]*(?:\n+|$)/.exec(
          src,
        );
      const kind = match?.[2] ?? "";
      if (!match || !(isCallout(kind) || Object.hasOwn(renderers, kind)))
        return undefined;
      return {
        type: "container",
        raw: match[0],
        kind,
        label: this.lexer.inlineTokens((match[3] ?? "").trim()),
        tokens: this.lexer.blockTokens(match[4] ?? ""),
      };
    },
    renderer(token) {
      const { kind, label, tokens } = token as ContainerToken;
      const title = this.parser.parseInline(label);
      if (!isCallout(kind))
        return renderers[kind]?.(title, tokens, this.parser) ?? "";
      return callout(
        kind,
        title || escapeHtml(words[kind]),
        this.parser.parse(tokens),
      );
    },
  };
}

/**
 * Turns a fence marked `packages`, such as `sh packages`, into a code group
 * with its npm commands for each package manager.
 */
export function expandPackages(token: Tokens.Code): void {
  const [lang = "sh", ...words] = (token.lang ?? "").split(/\s+/);
  if (!words.includes("packages")) return;
  const group: ContainerToken = {
    type: "container",
    raw: token.raw,
    kind: "code-group",
    label: [],
    tokens: packageCommands(token.text).map(({ manager, code }) => ({
      type: "code",
      raw: code,
      lang: `${lang} [${manager}]`,
      text: code,
    })),
  };
  Object.assign(token, group);
}
