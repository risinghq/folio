import {
  transformerMetaHighlight,
  transformerNotationDiff,
  transformerNotationErrorLevel,
  transformerNotationFocus,
  transformerNotationHighlight,
} from "@shikijs/transformers";
import type { ShikiTransformer } from "shiki";
import { createHighlighterCore, type HighlighterCore } from "shiki/core";
import { createOnigurumaEngine } from "shiki/engine/oniguruma";
import { bundledLanguages, type BundledLanguage } from "shiki/langs";

import { theme } from "./highlight.ts";

/**
 * The build's highlighter. It starts with no grammar and loads each one the
 * first time a page names it, so every Shiki language works and a site pays
 * only for the ones its pages use. `src/highlight.ts` stays the small one that
 * islands import in the browser.
 */
let highlighter: Promise<HighlighterCore> | undefined;
const grammars = new Map<string, Promise<void>>();

function shared(): Promise<HighlighterCore> {
  highlighter ??= createHighlighterCore({
    themes: [theme],
    langs: [],
    engine: createOnigurumaEngine(import("shiki/wasm")),
  });
  return highlighter;
}

/** Whether Shiki has a grammar for `lang`, loading it on first use. */
async function grammar(core: HighlighterCore, lang: string): Promise<boolean> {
  if (!(lang in bundledLanguages)) return false;
  let loading = grammars.get(lang);
  if (!loading) {
    loading = bundledLanguages[lang as BundledLanguage]().then((module) =>
      core.loadLanguage(module),
    );
    grammars.set(lang, loading);
  }
  await loading;
  return true;
}

/** The language a fence's info string names, such as `ts` in `ts {1,3} [a.ts]`. */
export function fenceLanguage(info: string | undefined): string {
  return /^[\w+#-]+/.exec(info ?? "")?.[0] ?? "text";
}

/** A code block's label: its `[file]`, or else its language. */
export function codeLabel(info: string | undefined): string {
  return /\[([^\]]+)\]/.exec(info ?? "")?.[1] ?? fenceLanguage(info);
}

/**
 * Gives an empty line a `<wbr>`, so its inline-block box keeps a line's
 * height and a mark on it still shows. It runs on the whole block, after the
 * notation transformers have removed their comments: they read each line's
 * last token and fail on a `<wbr>`.
 */
const emptyLines: ShikiTransformer = {
  name: "folio:empty-lines",
  code(node) {
    for (const line of node.children) {
      if (line.type === "element" && line.children.length === 0)
        line.children.push({
          type: "element",
          tagName: "wbr",
          properties: {},
          children: [],
        });
    }
  },
};

const transformers = [
  transformerMetaHighlight(),
  transformerNotationDiff(),
  transformerNotationFocus(),
  transformerNotationHighlight(),
  transformerNotationErrorLevel(),
  emptyLines,
];

/**
 * A fenced block as highlighted `<pre>` markup. `info` is the whole info
 * string; `{1,3-5}` in it marks lines, and `// [!code ...]` comments in the
 * code mark theirs. A language Shiki lacks renders as plain text.
 */
export async function highlightFence(
  code: string,
  info: string | undefined,
): Promise<string> {
  const core = await shared();
  const lang = fenceLanguage(info);
  const known = await grammar(core, lang);
  return core.codeToHtml(code, {
    lang: known ? lang : "text",
    theme: "folio",
    // VitePress accepts `ts{1,3}`; the meta parser needs the space.
    meta: { __raw: (info ?? "").slice(lang.length).replace("{", " {") },
    transformers,
  });
}
